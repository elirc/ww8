# Flow Traces

## Flow: Upload document from dashboard
1. `src/components/uploadDocumentForm.tsx` â€" form submit calls `useCreateDocumentMutation()`
2. `src/hooks/useDocuments.ts` â€" `useCreateDocumentMutation()` sends `POST /api/documents` via `apiFetchFormData()`
3. `src/app/api/documents/route.ts` â€" `POST()` route handler
4. `src/lib/auth/guards.ts` â€" `requireApiSession("document:create")` checks auth and RBAC
5. `src/lib/validation/documentSchemas.ts` â€" `uploadDocumentFormSchema.parse()` validates title and file
6. `src/services/documentService.ts` â€" `createDocument()` stores the file and creates the DB row
7. `src/lib/storage/fileStorage.ts` â€" `saveUploadedFile()` writes the source file to disk
8. `src/repositories/documentRepository.ts` â€" `createDocument()` inserts the `Document`
9. `src/repositories/auditLogRepository.ts` â€" `recordAuditLog()` writes `document.created`
10. Returns `201` and `src/hooks/useDocuments.ts` invalidates `["documents"]`

## Flow: Queue extraction and process worker
1. `src/components/documentDetailClient.tsx` â€" "Queue extraction" button calls `useRequestExtractionMutation()`
2. `src/hooks/useDocuments.ts` â€" `useRequestExtractionMutation()` sends `POST /api/documents/[documentId]/jobs`
3. `src/app/api/documents/[documentId]/jobs/route.ts` â€" route handler
4. `src/lib/auth/guards.ts` â€" `requireApiSession("document:request-extraction")`
5. `src/lib/validation/documentSchemas.ts` â€" `requestExtractionSchema.parse()`
6. `src/services/extractionJobService.ts` â€" `requestExtraction()` checks open jobs, validates state, updates document, creates queued job
7. `src/repositories/documentRepository.ts` â€" `hasOpenExtractionJob()`, `updateDocumentStatus()`, `createExtractionJob()`
8. `src/workers/runExtractionWorker.ts` â€" `runOnce()` later calls `processNextQueuedJob()`
9. `src/services/extractionJobService.ts` â€" `processNextQueuedJob()` claims the job and orchestrates extraction
10. `src/integrations/extraction/demoDocumentExtractor.ts` â€" `runDemoDocumentExtractor()` builds the structured payload
11. `src/repositories/documentRepository.ts` â€" `createExtractionVersion()`, `markJobSucceeded()`, `updateDocumentStatus()`
12. Returns draft version data visible on the detail page

## Flow: Reviewer approves a corrected version
1. `src/components/reviewVersionForm.tsx` â€" form submit calls `useCreateCorrectedVersionMutation()`
2. `src/hooks/useDocuments.ts` â€" mutation sends `POST /api/documents/[documentId]/versions`
3. `src/app/api/documents/[documentId]/versions/route.ts` â€" route handler
4. `src/lib/auth/guards.ts` â€" `requireApiSession("document:review")`
5. `src/lib/validation/documentSchemas.ts` â€" `manualCorrectionSchema.parse()`
6. `src/services/extractionReviewService.ts` â€" `createCorrectedVersion()` resolves the parent version, supersedes older approved versions, inserts a new approved version, and updates document state
7. `src/services/documentStatus.ts` â€" `assertDocumentStatusTransition()` enforces `READY_FOR_REVIEW -> APPROVED`
8. `src/repositories/documentRepository.ts` â€" `findLatestVersion()`, `supersedeApprovedVersions()`, `createExtractionVersion()`, `updateDocumentStatus()`
9. Returns `201` and the detail query is invalidated

## Flow: Export approved version downstream
1. `src/components/documentDetailClient.tsx` â€" export button calls `useExportDocumentMutation()`
2. `src/hooks/useDocuments.ts` â€" mutation sends `POST /api/documents/[documentId]/exports`
3. `src/app/api/documents/[documentId]/exports/route.ts` â€" route handler
4. `src/lib/auth/guards.ts` â€" `requireApiSession("document:export")`
5. `src/lib/validation/documentSchemas.ts` â€" `exportDocumentSchema.parse()`
6. `src/services/exportService.ts` â€" `exportLatestApprovedVersion()` rejects if there is no approved version
7. `src/repositories/documentRepository.ts` â€" `findLatestApprovedVersion()`, `createExportRun()`, `updateDocumentStatus()`
8. `src/integrations/exports/exportFactory.ts` â€" `exportToDestination()` chooses the adapter
9. `src/integrations/exports/erpJsonExporter.ts` or `src/integrations/exports/warehouseCsvExporter.ts` â€" formats downstream payload
10. Returns the created export run

## Flow: Permission rejection for extraction queue
1. `src/components/documentDetailClient.tsx` â€" a user attempts to queue extraction
2. `src/hooks/useDocuments.ts` â€" mutation sends `POST /api/documents/[documentId]/jobs`
3. `src/app/api/documents/[documentId]/jobs/route.ts` â€" route handler
4. `src/lib/auth/guards.ts` â€" `requireApiSession("document:request-extraction")`
5. `src/lib/auth/permissions.ts` â€" `assertPermission()` throws for `VIEWER`
6. `src/lib/http/response.ts` â€" `handleRouteError()` returns `403`
7. `src/app/api/documents/[documentId]/jobs/route.test.ts` â€" verifies this rejection path stays enforced

## Flow: Ownership-scoped document read
1. `src/components/documentDashboard.tsx` â€" mounts and calls `useDocumentsQuery()`
2. `src/hooks/useDocuments.ts` â€" query sends `GET /api/documents`
3. `src/app/api/documents/route.ts` â€" route handler
4. `src/lib/auth/guards.ts` â€" `requireApiSession("document:read")`
5. `src/services/documentService.ts` â€" `listDocumentsForActor()` builds the read scope with `buildReadScope()`
6. `src/repositories/documentRepository.ts` â€" `buildDocumentWhereForScope()` adds `uploadedById` when `canReadAllDocuments` is false
7. `src/repositories/documentRepository.test.ts` â€" verifies the scope filter is present for viewer reads
8. Returns only documents the viewer is allowed to see
