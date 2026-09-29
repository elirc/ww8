# Request Lifecycle

Request: Upload a new document
1. `src/app/api/documents/route.ts` â€" `POST()` calls `requireApiSession("document:create")`, parses multipart input with `parseFormData()`, and delegates to `makeDocumentService().createDocument()`
2. `src/lib/auth/guards.ts` â€" `requireApiSession()` resolves the cookie-backed session and enforces the `document:create` permission
3. `src/lib/validation/documentSchemas.ts` â€" `uploadDocumentFormSchema` validates `title` and file type before business logic runs
4. `src/services/documentService.ts` â€" `createDocument()` checks permission again, saves the uploaded file through `saveUploadedFile()`, inserts the document, and records an audit event
5. `src/lib/storage/fileStorage.ts` â€" `saveUploadedFile()` writes the source file under `storage/uploads`
6. `src/repositories/documentRepository.ts` â€" `createDocument()` inserts the `Document` row
7. `src/repositories/auditLogRepository.ts` â€" `recordAuditLog()` writes `document.created`
8. Returns `201` with `{ id, title, status }`

Request: Queue extraction for a document
1. `src/app/api/documents/[documentId]/jobs/route.ts` â€" `POST()` checks auth, parses JSON, and calls `makeExtractionJobService().requestExtraction()`
2. `src/lib/auth/guards.ts` â€" `requireApiSession("document:request-extraction")` rejects unauthorized roles before the service runs
3. `src/lib/validation/documentSchemas.ts` â€" `requestExtractionSchema.parse()` validates the extractor version payload
4. `src/services/extractionJobService.ts` â€" `requestExtraction()` verifies the document exists, rejects duplicate open jobs, validates the status transition with `assertDocumentStatusTransition()`, and wraps the write operations in `db.$transaction()`
5. `src/services/documentStatus.ts` â€" `assertDocumentStatusTransition()` allows `UPLOADED -> PROCESSING` and rejects invalid jumps
6. `src/repositories/documentRepository.ts` â€" `updateDocumentStatus()` sets the document to `PROCESSING`
7. `src/repositories/documentRepository.ts` â€" `createExtractionJob()` inserts a `QUEUED` job
8. `src/repositories/auditLogRepository.ts` â€" `recordAuditLog()` writes `document.extraction_requested`
9. Returns `201` with the queued job shape

Request: Worker processes a queued extraction job
1. `src/workers/runExtractionWorker.ts` â€" `runOnce()` calls `makeExtractionJobService().processNextQueuedJob()`
2. `src/services/extractionJobService.ts` â€" `processNextQueuedJob()` reads the oldest queued job with `findQueuedJob()`
3. `src/repositories/documentRepository.ts` â€" `markJobRunning()` claims the job with an optimistic `WHERE status = QUEUED` update
4. `src/integrations/extraction/demoDocumentExtractor.ts` â€" `runDemoDocumentExtractor()` produces a structured invoice payload
5. `src/repositories/documentRepository.ts` â€" `createExtractionVersion()` stores a new draft version
6. `src/repositories/documentRepository.ts` â€" `markJobSucceeded()` marks the job complete
7. `src/repositories/documentRepository.ts` â€" `updateDocumentStatus()` moves the document to `READY_FOR_REVIEW`
8. `src/repositories/auditLogRepository.ts` â€" `recordAuditLog()` writes `document.extraction_completed`
9. Returns a service result with `{ jobId, documentId, status: "SUCCEEDED" }`

Request: Reviewer approves a corrected version
1. `src/app/api/documents/[documentId]/versions/route.ts` â€" `POST()` checks auth, validates the correction payload, and calls `makeExtractionReviewService().createCorrectedVersion()`
2. `src/lib/auth/guards.ts` â€" `requireApiSession("document:review")` ensures only `ADMIN` or `REVIEWER` can continue
3. `src/lib/validation/documentSchemas.ts` â€" `manualCorrectionSchema` validates the full structured payload and its total-vs-line-item refinement
4. `src/services/extractionReviewService.ts` â€" `createCorrectedVersion()` resolves the base version, validates the document lifecycle transition, supersedes prior approved versions, creates the new approved version, and updates the document status
5. `src/services/documentStatus.ts` â€" `assertDocumentStatusTransition()` allows `READY_FOR_REVIEW -> APPROVED`
6. `src/repositories/documentRepository.ts` â€" `supersedeApprovedVersions()` prevents multiple simultaneous approved versions
7. `src/repositories/documentRepository.ts` â€" `createExtractionVersion()` inserts the new manual version
8. `src/repositories/documentRepository.ts` â€" `updateDocumentStatus()` moves the document to `APPROVED`
9. Returns `201` with the created version

Request: Unauthorized viewer attempts to queue extraction
1. `src/app/api/documents/[documentId]/jobs/route.ts` â€" `POST()` calls `requireApiSession("document:request-extraction")`
2. `src/lib/auth/guards.ts` â€" `requireApiSession()` resolves the session and calls `assertPermission()`
3. `src/lib/auth/permissions.ts` â€" `assertPermission()` throws `AuthorizationError`
4. `src/lib/http/response.ts` â€" `handleRouteError()` converts the error into a `403`
5. Returns `403` with `{ error: { code: "FORBIDDEN", ... } }`
