# Guided Reading Path

## Step 1 - src/lib/types/domain.ts
**Why read this:** It defines the shared language of the whole system before framework details show up.
**What to look for:** The roles, document statuses, version statuses, and the typed extraction payload.
**What to trace:** `src/lib/validation/documentSchemas.ts` and `src/lib/auth/permissions.ts` both depend on these types.
**What a junior would likely miss:** If these shared types drift from the database schema in `prisma/schema.prisma`, the app becomes confusing fast.

## Step 2 - prisma/schema.prisma
**Why read this:** It shows the relational backbone of the product in one place.
**What to look for:** How `Document`, `ExtractionJob`, `ExtractionVersion`, `ExportRun`, and `AuditLog` relate.
**What to trace:** Compare the models here with `src/repositories/documentRepository.ts`.
**What a junior would likely miss:** `ExtractionVersion` is the real source of truth for extracted data, not the `Document` row.

## Step 3 - src/lib/auth/permissions.ts
**Why read this:** It is the RBAC control center for the whole app.
**What to look for:** The `permissions` map and `assertPermission()` function.
**What to trace:** Follow usage into `src/lib/auth/guards.ts` and then into the API routes.
**What a junior would likely miss:** UI button visibility is not the security boundary; this file is.

## Step 4 - src/lib/auth/guards.ts
**Why read this:** This is where route and page auth actually become enforceable.
**What to look for:** `requireApiSession()` and `requirePageSession()`.
**What to trace:** These call `src/services/authService.ts`, which calls `src/repositories/sessionRepository.ts`.
**What a junior would likely miss:** The same auth source is reused across server pages and API routes, which avoids split-brain session logic.

## Step 5 - src/services/authService.ts
**Why read this:** It shows a clean cookie-session flow without burying auth in a library abstraction.
**What to look for:** `authenticate()`, `getSessionFromToken()`, and token hashing.
**What to trace:** `src/app/api/auth/login/route.ts` calls in; `src/repositories/userRepository.ts` and `src/repositories/sessionRepository.ts` are called out.
**What a junior would likely miss:** Raw session tokens are never stored in the database.

## Step 6 - src/lib/validation/documentSchemas.ts
**Why read this:** This is the runtime validation boundary for the domain.
**What to look for:** `extractionPayloadSchema` and the total-vs-line-item refinement.
**What to trace:** `src/app/api/documents/route.ts`, `src/app/api/documents/[documentId]/versions/route.ts`, and `src/lib/validation/documentSchemas.test.ts`.
**What a junior would likely miss:** Business-critical invariants can and should be enforced before services run.

## Step 7 - src/services/documentStatus.ts
**Why read this:** It makes lifecycle transitions explicit and reviewable.
**What to look for:** The `transitions` table and `assertDocumentStatusTransition()`.
**What to trace:** `src/services/extractionJobService.ts`, `src/services/extractionReviewService.ts`, and `src/services/exportService.ts`.
**What a junior would likely miss:** Status transitions are business rules, not just UI labels.

## Step 8 - src/repositories/documentRepository.ts
**Why read this:** It shows how query shape, ownership scoping, and lifecycle data are all kept out of the UI.
**What to look for:** `buildDocumentWhereForScope()`, `findDocumentDetail()`, and the write helpers.
**What to trace:** Called by `src/services/documentService.ts`, `src/services/extractionJobService.ts`, `src/services/extractionReviewService.ts`, and `src/services/exportService.ts`.
**What a junior would likely miss:** The ownership filter for viewers must live at the query boundary, not in React.

## Step 9 - src/services/documentService.ts
**Why read this:** It is the cleanest example of service-layer orchestration in the repo.
**What to look for:** `buildReadScope()`, `listDocumentsForActor()`, and `createDocument()`.
**What to trace:** Called by `src/app/api/documents/route.ts`; calls `src/lib/storage/fileStorage.ts`, `src/repositories/documentRepository.ts`, and `src/repositories/auditLogRepository.ts`.
**What a junior would likely miss:** The service decides scope, then the repository enforces it.

## Step 10 - src/services/extractionJobService.ts
**Why read this:** It shows async workflow design and transaction-wrapped state changes.
**What to look for:** `requestExtraction()` and `processNextQueuedJob()`.
**What to trace:** Called by `src/app/api/documents/[documentId]/jobs/route.ts` and `src/workers/runExtractionWorker.ts`; calls `src/integrations/extraction/demoDocumentExtractor.ts`.
**What a junior would likely miss:** The optimistic claim step is what keeps multiple workers from processing the same job.

## Step 11 - src/services/extractionReviewService.ts
**Why read this:** It handles the most important review-domain rule: version approval.
**What to look for:** `createCorrectedVersion()` and the supersede-before-approve pattern.
**What to trace:** Called by `src/app/api/documents/[documentId]/versions/route.ts`; calls `src/repositories/documentRepository.ts`.
**What a junior would likely miss:** Approval is not just "save edited data"; it also changes document state and prior version status.

## Step 12 - src/services/exportService.ts
**Why read this:** It demonstrates how to keep downstream integrations from leaking into the core domain.
**What to look for:** The approved-version guard and `exportToDestination()`.
**What to trace:** Called by `src/app/api/documents/[documentId]/exports/route.ts`; calls `src/integrations/exports/exportFactory.ts`.
**What a junior would likely miss:** Exporting draft data is a real product bug, so the service blocks it centrally.

## Step 13 - src/hooks/useDocuments.ts
**Why read this:** It shows the client-side contract with the REST API.
**What to look for:** The query keys and mutation invalidation patterns.
**What to trace:** Called by `src/components/documentDashboard.tsx`, `src/components/documentDetailClient.tsx`, and `src/components/reviewVersionForm.tsx`.
**What a junior would likely miss:** Cache invalidation is part of correctness, not just a UI concern.

## Step 14 - src/app/api/documents/[documentId]/jobs/route.ts
**Why read this:** This is a compact example of the project's route-handler style.
**What to look for:** The order of auth, validation, service call, and response formatting.
**What to trace:** Compare it with `src/app/api/documents/[documentId]/jobs/route.test.ts`.
**What a junior would likely miss:** Thin routes are easier to review and harder to accidentally overstuff with business logic.

## Step 15 - src/workers/runExtractionWorker.ts
**Why read this:** It closes the loop on the async workflow.
**What to look for:** How the worker reuses `makeExtractionJobService()` instead of inventing a second processing path.
**What to trace:** It calls `src/services/extractionJobService.ts`, which then calls repository and integration layers.
**What a junior would likely miss:** Reuse between worker and API code is what keeps business logic consistent.

