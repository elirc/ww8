# Request Lifecycle

Every API route follows the same envelope: success bodies are `{ data: ... }` (`src/lib/http/response.ts:16-22`), errors are `{ error: { code, message, details? } }` (`:24-64`). Status codes come from the error classes in `src/lib/errors.ts`: `AuthenticationError` 401, `AuthorizationError` 403, `NotFoundError` 404, `ConflictError` 409, `ValidationBoundaryError` 422. A `ZodError` is wrapped into a 422 with `error.flatten()` as details (`response.ts:25-37`). Anything else is logged with `console.error` and returned as `500 INTERNAL_SERVER_ERROR` (`:52-63`).

## Request: Upload a new document

1. `src/app/api/documents/route.ts:30-41` — `POST()` calls `requireApiSession("document:create")` (`:32`), parses multipart input with `parseFormData()` (`:33`), and delegates to `makeDocumentService().createDocument()` (`:35`).
2. `src/lib/auth/guards.ts:18-32` — `requireApiSession()` resolves the cookie-backed session and enforces `document:create` (ADMIN, OPS, REVIEWER).
3. `src/lib/http/request.ts:23-29` — `parseFormData()` turns `request.formData()` into a plain object with `Object.fromEntries()` and runs `uploadDocumentFormSchema.parse()`.
4. `src/lib/validation/documentSchemas.ts:63-73` — `title` must be 3–120 characters; `file` must be a non-empty `File` whose `type` is PDF, PNG, JPEG, or WEBP. The type is the client-declared MIME type; the bytes are not sniffed. There is no maximum size.
5. `src/services/documentService.ts:51-80` — `createDocument()` re-checks the permission (`:52`), saves the file (`:54`), inserts the row (`:56-63`), and writes an audit event (`:65-73`).
6. `src/lib/storage/fileStorage.ts:25-43` — `saveUploadedFile()` reads the whole upload into memory (`:30`), names it `<randomUUID><original extension>` (`:27-28`), and writes it under the upload root (`:35`). It returns a cwd-relative `storagePath` with forward slashes (`:39`).
7. `src/repositories/documentRepository.ts:210-224` — `createDocument()` inserts the `Document` with status `UPLOADED`.
8. `src/repositories/auditLogRepository.ts:15-27` — `recordAuditLog()` writes `document.created`.
9. Returns `201` with `{ data: { id, title, status } }` (`documentService.ts:75-79`).

Failure note: the file is written before the database insert and nothing deletes it if the insert or audit write fails, so failures leave orphan files on disk.

## Request: Queue extraction for a document

1. `src/app/api/documents/[documentId]/jobs/route.ts:18-36` — `POST()` guards (`:23`), awaits the async `params` (`:24`), parses JSON (`:25`), and calls `requestExtraction()` (`:27-30`).
2. `src/lib/auth/guards.ts` — `requireApiSession("document:request-extraction")` rejects REVIEWER and VIEWER with 403 before the body is read.
3. `src/lib/validation/documentSchemas.ts:81-83` — `requestExtractionSchema` defaults `extractorVersion` to `"demo-extractor-v1"`. An empty JSON object is valid; a missing or malformed body is not (see the 500 note below).
4. `src/services/extractionJobService.ts:39-78` — `requestExtraction()`:
   - re-checks permission (`:43`);
   - loads the document unscoped (`:44`) → 404 if missing (`:46-48`);
   - rejects with 409 if a `QUEUED` or `RUNNING` job exists (`:50-52`);
   - validates `current → PROCESSING` (`:54`). This check can never fail: every status except `PROCESSING` lists `PROCESSING` as a target in `documentStatus.ts:15-22`, and `PROCESSING → PROCESSING` hits the self-transition early return. The open-job check is the real guard; re-extraction is allowed from `APPROVED` and `EXPORTED` too;
   - inside `db.$transaction` (`:56-65`) sets the document to `PROCESSING` and inserts a `QUEUED` job;
   - after commit, writes `document.extraction_requested` (`:67-75`).
5. Returns `201` with the raw Prisma `ExtractionJob` row.

Race note: steps "open job?" and "transition legal?" happen before the transaction. Two simultaneous requests can both pass and create two `QUEUED` jobs.

## Request: Worker processes a queued extraction job

1. `src/workers/runExtractionWorker.ts:14-24` — `runOnce()` calls `processNextQueuedJob()`. The same method is reachable over HTTP at `POST /api/admin/worker/run-once` (`src/app/api/admin/worker/run-once/route.ts:16-26`, guarded by `worker:run`).
2. `src/services/extractionJobService.ts:81` — `findQueuedJob()` returns the oldest `QUEUED` job with its document (`documentRepository.ts:270-279`).
3. `:87` — `markJobRunning()` claims with `updateMany where { id, status: "QUEUED" }` (`documentRepository.ts:281-295`). If another worker won, `count` is 0 and the method returns `null` (`:90-92`). The losing worker does not try the next job; it waits for the next poll.
4. `:95` — reads the latest version number outside any transaction.
5. `:96-101` — `runDemoDocumentExtractor()` returns a fixed invoice payload (`src/integrations/extraction/demoDocumentExtractor.ts:26-70`). The payload is not run through `extractionPayloadSchema`.
6. `:103-117` — one transaction: insert a `DRAFT`, `AUTOMATED` version numbered `latest + 1` with `schemaName: "invoice.v1"`, mark the job `SUCCEEDED`, set the document to `READY_FOR_REVIEW` (no transition check).
7. `:119-127` — audit `document.extraction_completed`, attributed to the requesting user.
8. Returns `{ jobId, documentId, status: "SUCCEEDED" }`.
9. On any error (`:134-154`): one transaction marks the job `FAILED` and the document `FAILED`, an audit row `document.extraction_failed` is written, and the error is rethrown (`:153`). Through the admin route that rethrow becomes a `500` even though the failure was fully recorded. In continuous worker mode it ends the process (`runExtractionWorker.ts:40-43`).

## Request: Reviewer approves a corrected version

1. `src/app/api/documents/[documentId]/versions/route.ts:18-38` — `POST()` guards with `document:review` (`:23`), parses `manualCorrectionSchema` (`:25`), and calls `createCorrectedVersion()` (`:27-32`).
2. `src/lib/validation/documentSchemas.ts:85-89` — `manualCorrectionSchema`: optional `baseVersionId`, `approve` defaulting to `true`, and a full `extractedData` payload.
3. `documentSchemas.ts:28-61` — `extractionPayloadSchema` requires ISO dates, a 3-letter currency, at least one line item, confidence values in [0, 1], and (via `superRefine`, `:50-61`) a `totalAmount` within 0.01 of the line-item sum. It does not check `amount === quantity * unitPrice` per line.
4. `src/services/extractionReviewService.ts:33-107` — `createCorrectedVersion()`:
   - re-checks permission (`:42`), loads the document (`:43`) → 404;
   - loads the latest version (`:49`) → 409 if there is none (`:51-53`);
   - if `baseVersionId` is given, verifies it belongs to this document (`:57-65`) → 404 otherwise;
   - picks `nextStatus` = `APPROVED` or `READY_FOR_REVIEW` (`:67`) and validates the transition (`:68`);
   - transaction (`:70-93`): when approving, supersede all currently `APPROVED` versions (`:71-73`); insert the new `MANUAL_CORRECTION` version numbered `latest + 1` (`:75-88`); update the document status (`:90`);
   - after commit, audit `document.version_created` (`:95-104`).
5. Returns `201` with the raw Prisma `ExtractionVersion` row.

Edge cases worth knowing: approving while the document is `PROCESSING` (a job is queued) is rejected because `PROCESSING → APPROVED` is not in the table. A non-approving correction (`approve: false`) on an `APPROVED` document is also rejected (`APPROVED → READY_FOR_REVIEW` is not allowed), and it does not supersede anything, so the previous approval stays current.

## Request: Export the latest approved version

1. `src/app/api/documents/[documentId]/exports/route.ts:18-36` — guards with `document:export` (`:23`), parses `exportDocumentSchema` (`:25`; `destination` must be `ERP_JSON` or `DATA_WAREHOUSE_CSV`).
2. `src/services/exportService.ts:33-92` — `exportLatestApprovedVersion()`: permission (`:40`), document (`:41-45`), latest `APPROVED` version (`:47`) → 409 if none (`:49-51`), transition to `EXPORTED` (`:53`).
3. `:55-62` — calls the adapter through `exportToDestination()` (`src/integrations/exports/exportFactory.ts:32-44`).
4. `:64-79` — transaction: insert an `ExportRun` with status `SUCCEEDED` and the adapter payload; set the document to `EXPORTED`.
5. `:81-89` — audit `document.exported`.
6. Returns `201` with the raw `ExportRun`, including `exportedPayload`.

## Request: Unauthorized viewer attempts to queue extraction

1. `src/app/api/documents/[documentId]/jobs/route.ts:23` — `requireApiSession("document:request-extraction")`.
2. `src/lib/auth/guards.ts:27-29` — calls `assertPermission()`.
3. `src/lib/auth/permissions.ts:31-37` — throws `AuthorizationError("VIEWER cannot perform permission document:request-extraction")`.
4. `src/lib/http/response.ts:39-50` — `handleRouteError()` maps it to `403`.
5. Returns `403` with `{ error: { code: "FORBIDDEN", message: "VIEWER cannot perform permission document:request-extraction" } }`. The JSON body is never parsed, and the service is never constructed.

## Cross-cutting: the 500 that should be a 400

`parseJsonBody()` (`src/lib/http/request.ts:15-21`) calls `await request.json()` with no try/catch. A request with an empty or non-JSON body throws a `SyntaxError`, which is not a `ZodError` or `AppError`, so `handleRouteError()` logs it and returns 500. Every JSON route (`login`, `jobs`, `versions`, `exports`) has this behaviour. Wrapping the parse and throwing `ValidationBoundaryError` would turn it into a 422.

## Exercises

- **Goal:** Predict the status code for queueing extraction on a `READY_FOR_REVIEW` document with no open job. **Check:** `READY_FOR_REVIEW` lists `PROCESSING` in `documentStatus.ts:18`, so the request succeeds with 201 — re-extraction after a draft is allowed.
- **Goal:** Predict what an ADMIN sees exporting an already-exported document. **Check:** `findLatestApprovedVersion()` still finds the approved version (export does not change version status), and `EXPORTED → EXPORTED` passes the self-transition early return at `documentStatus.ts:28-30`, so a second `ExportRun` is created.
- **Goal:** Find which response leaks internal field names. **Check:** `POST /api/documents/[id]/jobs`, `/versions`, and `/exports` return raw Prisma rows (`jsonCreated(job)`, `jsonCreated(version)`, `jsonCreated(result)`), unlike `POST /api/documents`, which returns a hand-picked `{ id, title, status }`.
