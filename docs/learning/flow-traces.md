# Flow Traces

Each trace follows one user action from the click to the database and back. Line numbers refer to the current files; re-check them after edits.

## Flow: Upload document from dashboard
1. `src/components/uploadDocumentForm.tsx:30-46` — submit handler returns early when no file is chosen (`:33-35`), otherwise calls `createDocumentMutation.mutate({ title, file })`. The form renders `null` for `VIEWER` (`:23-25`).
2. `src/hooks/useDocuments.ts:38-55` — `useCreateDocumentMutation()` builds a `FormData` and sends `POST /api/documents` via `apiFetchFormData()` (`src/hooks/apiClient.ts:63-70`), which deliberately omits the JSON content-type header so the browser sets the multipart boundary.
3. `src/app/api/documents/route.ts:30-41` — `POST()` route handler.
4. `src/lib/auth/guards.ts:18-32` — `requireApiSession("document:create")`.
5. `src/lib/http/request.ts:23-29` + `src/lib/validation/documentSchemas.ts:63-73` — `uploadDocumentFormSchema` validates title length and client-declared MIME type.
6. `src/services/documentService.ts:51-80` — `createDocument()`.
7. `src/lib/storage/fileStorage.ts:25-43` — `saveUploadedFile()` writes `<uuid><ext>` under the upload root.
8. `src/repositories/documentRepository.ts:210-224` — `createDocument()` inserts the row with status `UPLOADED`.
9. `src/repositories/auditLogRepository.ts:15-27` — `document.created`.
10. Returns `201`; `useDocuments.ts:52` invalidates `["documents"]`, and the form clears itself in its `onSuccess` (`uploadDocumentForm.tsx:40-43`).

## Flow: Queue extraction and process worker
1. `src/components/documentDetailClient.tsx:64-72` — the "Queue extraction" button (shown to ADMIN and OPS for every status) calls `requestExtractionMutation.mutate("demo-extractor-v1")`.
2. `src/hooks/useDocuments.ts:57-71` — sends `POST /api/documents/[documentId]/jobs`.
3. `src/app/api/documents/[documentId]/jobs/route.ts:18-36` — route handler.
4. `src/lib/auth/guards.ts` — `requireApiSession("document:request-extraction")`.
5. `src/lib/validation/documentSchemas.ts:81-83` — `requestExtractionSchema`.
6. `src/services/extractionJobService.ts:39-78` — `requestExtraction()` checks for an open job, validates the (always-legal) transition to `PROCESSING`, then in one transaction updates the document and creates the `QUEUED` job.
7. `src/repositories/documentRepository.ts` — `hasOpenExtractionJob()` (`:243-254`), `updateDocumentStatus()` (`:232-241`), `createExtractionJob()` (`:256-268`).
8. Later: `src/workers/runExtractionWorker.ts:14-24` (`runOnce()`), or the "Run worker once" button (`documentDetailClient.tsx:73-81`) → `useRunWorkerMutation()` (`useDocuments.ts:109-122`) → `POST /api/admin/worker/run-once`.
9. `src/services/extractionJobService.ts:80-155` — `processNextQueuedJob()` takes the oldest queued job in the whole system, not necessarily this document's job.
10. `src/integrations/extraction/demoDocumentExtractor.ts:26-70` — builds the payload from the file name and title only.
11. `src/repositories/documentRepository.ts` — `createExtractionVersion()` (`:364-383`), `markJobSucceeded()` (`:312-321`), `updateDocumentStatus()`.
12. After the invalidation, `GET /api/documents/[documentId]` returns the new `DRAFT` version first in `versions` (ordered by `versionNumber desc`, `documentRepository.ts:137-143`), and the review form re-mounts with it because its `key` is the version id (`reviewVersionForm.tsx:133`).

## Flow: Reviewer approves a corrected version
1. `src/components/reviewVersionForm.tsx:50-79` — submit handler builds a full payload from form state. It parses the line-item textarea with `JSON.parse` (`:63`), converts the total with `Number()` (`:61`), forces every confidence to 1 (`:64-72`), and always sends `approve: true` (`:55`).
2. `src/hooks/useDocuments.ts:73-91` — `POST /api/documents/[documentId]/versions`.
3. `src/app/api/documents/[documentId]/versions/route.ts:18-38` — route handler.
4. `src/lib/auth/guards.ts` — `requireApiSession("document:review")`.
5. `src/lib/validation/documentSchemas.ts:85-89` — `manualCorrectionSchema` (including the total-equals-line-items refinement at `:50-61`).
6. `src/services/extractionReviewService.ts:33-107` — `createCorrectedVersion()`: verify the base version belongs to the document, check the transition, supersede prior approvals, insert, update status.
7. `src/services/documentStatus.ts:24-37` — `READY_FOR_REVIEW → APPROVED` is legal; `APPROVED → APPROVED` passes as a self-transition.
8. `src/repositories/documentRepository.ts` — `findLatestVersion()` (`:323-328`), `findVersionById()` (`:343-347`), `supersedeApprovedVersions()` (`:349-362`), `createExtractionVersion()`, `updateDocumentStatus()`.
9. Returns `201`; the hook invalidates list and detail.

Failure path to know: if the textarea holds invalid JSON, `JSON.parse` throws inside the event handler before `mutate()` runs. The mutation's `error` state is never set, so the error block at `reviewVersionForm.tsx:113-115` stays empty and the user sees nothing.

## Flow: Export approved version downstream
1. `src/components/documentDetailClient.tsx:82-99` — "Export ERP JSON" / "Export Warehouse CSV" buttons, shown to ADMIN and OPS regardless of status.
2. `src/hooks/useDocuments.ts:93-107` — `POST /api/documents/[documentId]/exports`.
3. `src/app/api/documents/[documentId]/exports/route.ts:18-36` — route handler.
4. `src/lib/auth/guards.ts` — `requireApiSession("document:export")`.
5. `src/lib/validation/documentSchemas.ts:91-93` — `exportDocumentSchema`.
6. `src/services/exportService.ts:33-92` — rejects with 409 when no approved version exists (`:49-51`) or the transition is illegal (`:53`).
7. `src/integrations/exports/exportFactory.ts:32-44` — `exportToDestination()` picks the adapter.
8. `src/integrations/exports/erpJsonExporter.ts:14-32` or `src/integrations/exports/warehouseCsvExporter.ts:19-55` — builds the payload. The CSV adapter joins raw values with commas (`:43`), so a line-item description containing a comma — and the demo extractor puts the source file name into a description (`demoDocumentExtractor.ts:33`) — shifts the columns.
9. `src/repositories/documentRepository.ts` — `createExportRun()` (`:385-402`) and `updateDocumentStatus()` in one transaction.
10. Returns `201` with the export run.

## Flow: Permission rejection for extraction queue
1. The UI never shows "Queue extraction" to a VIEWER or REVIEWER (`documentDetailClient.tsx:64`), so this path is reached only by calling the API directly (curl, devtools, a script).
2. `src/app/api/documents/[documentId]/jobs/route.ts:23` — `requireApiSession("document:request-extraction")`.
3. `src/lib/auth/permissions.ts:31-37` — `assertPermission()` throws for `VIEWER` (and for `REVIEWER`).
4. `src/lib/http/response.ts:39-50` — `handleRouteError()` returns `403`.
5. `src/app/api/documents/[documentId]/jobs/route.test.ts:21-43` — asserts the route turns an `AuthorizationError` from the guard into a 403. The guard itself is mocked (`:6-8`), so the test does not prove that `VIEWER` is missing from the `document:request-extraction` list.

## Flow: Ownership-scoped document read
1. `src/components/documentDashboard.tsx:21` — mounts and calls `useDocumentsQuery()`.
2. `src/hooks/useDocuments.ts:23-28` — `GET /api/documents` under query key `["documents"]`.
3. `src/app/api/documents/route.ts:18-28` — route handler.
4. `src/lib/auth/guards.ts` — `requireApiSession("document:read")`.
5. `src/services/documentService.ts:35-38` — `listDocumentsForActor()` builds the scope with `buildReadScope()`.
6. `src/repositories/documentRepository.ts:33-46` — `buildDocumentWhereForScope()` adds `uploadedById` when `canReadAllDocuments` is false.
7. `src/repositories/documentRepository.test.ts:5-15` — verifies the helper adds the filter for a scoped scope object.
8. Returns only documents the viewer uploaded — with the seeded data, none (see `docs/architecture/auth-and-permissions.md`).

## Flow: Login and redirect
1. `src/app/page.tsx:15-18` — the home page redirects to `/documents` if any session cookie exists, else to `/login`. It does not validate the cookie.
2. `src/app/(auth)/login/page.tsx:60-85` — posts `{ email, password }` to `/api/auth/login` with `fetch` and, on success, does a full navigation to `/documents` (`:84`).
3. `src/app/api/auth/login/route.ts:18-32` → `authService.authenticate()` → cookie written.
4. `src/app/(dashboard)/layout.tsx:21` — `requirePageSession("document:read")` resolves the cookie; an expired or revoked cookie is redirected back to `/login` here.

## Exercises

- **Goal:** Show that "Run worker once" may process a different document. **Check:** `findQueuedJob()` (`documentRepository.ts:270-279`) filters only by `status: "QUEUED"`, ordered by `createdAt asc`, with no `documentId` argument.
- **Goal:** Reproduce the silent review failure on paper. **Check:** In `reviewVersionForm.tsx`, `JSON.parse` at `:63` sits inside the object literal passed to `mutate()` at `:53`, so it is evaluated before `mutate` is called and any exception escapes the `onSubmit` handler.
- **Goal:** Locate where list and detail caches are linked. **Check:** Detail uses key `["documents", documentId]` (`useDocuments.ts:32`), list uses `["documents"]` (`:25`); React Query treats the list key as a prefix of the detail key, so invalidating `["documents"]` refreshes both.
