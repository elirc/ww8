# Guided Reading Path

Fifteen steps, ordered so each file only depends on files you have already read. Every step ends with an exercise whose **Check** is something you can confirm by reading the code — no running required.

## Step 1 - src/lib/types/domain.ts
**Why read this:** It defines the shared vocabulary before any framework code appears.
**What to look for:** The `as const` arrays for roles, statuses, and destinations (`:12-48`); the `DocumentExtractionPayload` shape (`:62-75`); and the DTOs `DocumentListItem`, `DocumentDetail` (`:84-138`).
**What to trace:** `src/lib/validation/documentSchemas.ts:13-19` imports the arrays to build `z.enum(...)`; `src/lib/auth/permissions.ts:13` imports `UserRole` and `SessionUser`.
**What a junior would likely miss:** These arrays duplicate the Prisma enums by hand. Nothing checks they match `prisma/schema.prisma`.
**Exercise — Goal:** Confirm the duplication. **Check:** `documentStatuses` (`domain.ts:15-22`) lists the same six values, in the same order, as `enum DocumentStatus` in `prisma/schema.prisma`.

## Step 2 - prisma/schema.prisma
**Why read this:** The relational backbone in one file.
**What to look for:** The relations between `Document`, `ExtractionJob`, `ExtractionVersion`, `ExportRun`, and `AuditLog`; the self-relation `VersionLineage`; the `@@unique([documentId, versionNumber])`; and the mix of `Cascade`, `Restrict`, and `SetNull` delete rules.
**What to trace:** Compare each model with the matching functions in `src/repositories/documentRepository.ts`.
**What a junior would likely miss:** `ExtractionVersion` is the record of extracted data; `Document` holds only workflow state.
**Exercise — Goal:** Find which user relation is nullable. **Check:** Only `ExtractionVersion.reviewedBy` is optional (`User?`) with `onDelete: SetNull`; every other user relation on `Document`, `ExtractionJob`, `ExtractionVersion`, `ExportRun`, and `AuditLog` is required with `onDelete: Restrict` (only `Session.user` cascades).

## Step 3 - src/lib/auth/permissions.ts
**Why read this:** The RBAC control center.
**What to look for:** The `permissions` map (`:15-23`), `hasPermission()` (`:27-29`), `assertPermission()` (`:31-37`).
**What to trace:** Usage in `src/lib/auth/guards.ts` and in each service's first line.
**What a junior would likely miss:** UI button visibility is not the security boundary; this file is. Also: `VIEWER` is missing from `document:create`.
**Exercise — Goal:** Count who can approve. **Check:** `document:review` lists exactly `ADMIN` and `REVIEWER` (`:19`); OPS can export but cannot approve.

## Step 4 - src/lib/auth/guards.ts
**Why read this:** Where page and route auth become enforceable.
**What to look for:** `requireApiSession()` (`:18-32`) throws; `requirePageSession()` (`:34-48`) redirects.
**What to trace:** Both call `makeAuthService().getSessionFromToken()` → `findActiveSessionByTokenHash()`.
**What a junior would likely miss:** On pages, a permission failure throws instead of redirecting (`:43-45`).
**Exercise — Goal:** Spot the duplicated logic. **Check:** Lines 19-21 and 35-37 are identical; the functions differ only in what happens when the session is missing.

## Step 5 - src/services/authService.ts
**Why read this:** A complete cookie-session flow without a library.
**What to look for:** `hashToken()` (`:24-26`), `authenticate()` (`:36-68`), `getSessionFromToken()` (`:70-87`), `logout()` (`:89-95`).
**What to trace:** `src/app/api/auth/login/route.ts` calls in; `userRepository.ts` and `sessionRepository.ts` are called out.
**What a junior would likely miss:** Raw tokens never reach the database. A database leak exposes only hashes.
**Exercise — Goal:** Find the timing side channel. **Check:** The unknown-email branch (`:39-41`) returns before `compare()` runs at `:43`.

## Step 6 - src/lib/validation/documentSchemas.ts
**Why read this:** The runtime validation boundary.
**What to look for:** `extractionPayloadSchema` (`:28-61`) and its `superRefine` (`:50-61`); `uploadDocumentFormSchema` (`:63-73`); `manualCorrectionSchema` (`:85-89`).
**What to trace:** `src/app/api/documents/route.ts:33`, `src/app/api/documents/[documentId]/versions/route.ts:25`, and `src/lib/validation/documentSchemas.test.ts`.
**What a junior would likely miss:** Cross-field invariants belong in the schema. Also notice what is not checked: per-line `amount = quantity × unitPrice`, file size, and whether the currency is real.
**Exercise — Goal:** Find dead schemas. **Check:** `createDocumentResponseSchema`, `sessionUserSchema`, `documentVersionSummarySchema`, and `sanityCheckEnumsSchema` (`:75-112`) are not imported anywhere under `src`.

## Step 7 - src/services/documentStatus.ts
**Why read this:** Lifecycle transitions as data.
**What to look for:** The `transitions` table (`:15-22`) and the self-transition early return (`:28-30`).
**What to trace:** `extractionJobService.ts:54`, `extractionReviewService.ts:68`, `exportService.ts:53`.
**What a junior would likely miss:** The early return makes `EXPORTED → EXPORTED` legal, which is how repeat exports get through.
**Exercise — Goal:** Prove the queue-time check is a no-op. **Check:** For each key in `transitions`, either the key is `PROCESSING` or its array contains `"PROCESSING"`.

## Step 8 - src/repositories/documentRepository.ts
**Why read this:** Query shape, ownership scoping, and all lifecycle writes.
**What to look for:** `buildDocumentWhereForScope()` (`:33-46`), `findDocumentDetail()` (`:122-208`), `markJobRunning()` (`:281-295`), `supersedeApprovedVersions()` (`:349-362`).
**What to trace:** Called by all four document-related services.
**What a junior would likely miss:** `findDocumentById()` (`:226-230`) is unscoped and is what the write services use.
**Exercise — Goal:** Find the unbounded include. **Check:** In `listDocuments()`, `extractionJobs` has `take: 1` (`:107`) but `extractionVersions` (`:109-115`) has no `take`.

## Step 9 - src/services/documentService.ts
**Why read this:** The simplest service.
**What to look for:** `buildReadScope()` (`:26-31`), `listDocumentsForActor()` (`:35-38`), `createDocument()` (`:51-80`).
**What to trace:** Called by `src/app/api/documents/route.ts` and `src/app/api/documents/[documentId]/route.ts`.
**What a junior would likely miss:** The file is saved (`:54`) before the row is inserted (`:56`), with no cleanup on failure.
**Exercise — Goal:** Find dead code. **Check:** `getDocumentOrThrow()` (`:82-90`) has no callers under `src`.

## Step 10 - src/services/extractionJobService.ts
**Why read this:** Async workflow, an optimistic claim, and a failure branch.
**What to look for:** `requestExtraction()` (`:39-78`) and `processNextQueuedJob()` (`:80-155`).
**What to trace:** Called by the jobs route, the run-once route, and the worker; calls the extractor.
**What a junior would likely miss:** The claim prevents double processing, but the open-job check in `requestExtraction()` is not atomic, so double queueing is still possible.
**Exercise — Goal:** Find what happens to the error. **Check:** The `catch` block (`:134-154`) records failure, then `throw error;` at `:153`.

## Step 11 - src/services/extractionReviewService.ts
**Why read this:** Approval semantics.
**What to look for:** Base-version ownership check (`:57-65`) and supersede-before-insert inside one transaction (`:70-93`).
**What to trace:** Called by the versions route.
**What a junior would likely miss:** The new version is numbered from `latestVersion` read at `:49`, outside the transaction.
**Exercise — Goal:** Confirm cross-document base versions are rejected. **Check:** `:60` compares `parentVersion.documentId !== document.id` and throws `NotFoundError`.

## Step 12 - src/services/exportService.ts
**Why read this:** Keeping downstream integrations out of the core domain.
**What to look for:** The approved-version guard (`:47-51`), the adapter call (`:55-62`), the transaction (`:64-79`).
**What to trace:** Called by the exports route; calls `exportFactory.ts`.
**What a junior would likely miss:** The side effect runs before the record is written, and the record always says `SUCCEEDED`.
**Exercise — Goal:** Find the unused enum values. **Check:** No file under `src` writes `ExportRunStatus.PENDING` or `ExportRunStatus.FAILED`.

## Step 13 - src/hooks/useDocuments.ts
**Why read this:** The client contract with the REST API.
**What to look for:** Query keys (`:25`, `:32`) and `onSuccess` invalidations.
**What to trace:** Called by `documentDashboard.tsx`, `documentDetailClient.tsx`, `reviewVersionForm.tsx`, `uploadDocumentForm.tsx`, and `logoutButton.tsx` (`useLogoutMutation()`).
**What a junior would likely miss:** Invalidation is part of correctness; without it the detail page shows stale status after a mutation.
**Exercise — Goal:** Find the copy-paste slip. **Check:** `useRunWorkerMutation()` invalidates `["documents"]` on both `:118` and `:119`.

## Step 14 - src/app/api/documents/[documentId]/jobs/route.ts
**Why read this:** A compact example of the route style.
**What to look for:** guard (`:23`) → params (`:24`) → body (`:25`) → service (`:27-30`) → `jsonCreated` (`:32`) / `handleRouteError` (`:34`).
**What to trace:** Compare with `src/app/api/documents/[documentId]/jobs/route.test.ts`.
**What a junior would likely miss:** Guard-first ordering means unauthorized callers never trigger body parsing.
**Exercise — Goal:** Predict the status for a POST with no body. **Check:** `parseJsonBody()` calls `request.json()` unguarded (`src/lib/http/request.ts:19`); the resulting `SyntaxError` is neither `ZodError` nor `AppError`, so `handleRouteError()` returns 500 (`response.ts:52-63`).

## Step 15 - src/workers/runExtractionWorker.ts
**Why read this:** Closes the async loop.
**What to look for:** `--once` handling (`:27-32`), the infinite loop (`:34-37`), the top-level catch (`:40-43`).
**What to trace:** Calls `src/services/extractionJobService.ts`.
**What a junior would likely miss:** One thrown error from `runOnce()` exits the whole worker.
**Exercise — Goal:** Make the loop survive failures. **Check:** Your change wraps the `await runOnce()` at `:35` in try/catch (logging the error) so the `setTimeout` at `:36` still runs.
