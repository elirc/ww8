# Architecture Overview

LedgerFlow is a single-product document processing pipeline. A user uploads a source file, an operator queues extraction, the worker creates a draft structured version, a reviewer approves a corrected version, and an operator exports the latest approved version.

## Top-level layers

- `src/app`
  Example files: `src/app/api/documents/route.ts`, `src/app/(dashboard)/documents/page.tsx`
  HTTP entrypoints and page routing. Every API route follows the same four-step shape: guard, parse, call one service method, wrap the result. `src/app/api/documents/[documentId]/jobs/route.ts:23-35` is the cleanest example. No route contains business rules.

- `src/components`
  Example files: `src/components/documentDashboard.tsx`, `src/components/documentDetailClient.tsx`
  Interactive client UI. Components call hooks; they also hide buttons by role (for example `documentDetailClient.tsx:64`, `:73`, `:82`). Those checks are cosmetic — the server re-checks every action.

- `src/hooks`
  Example files: `src/hooks/useDocuments.ts`, `src/hooks/apiClient.ts`
  Translates UI actions into REST calls and cache invalidation. `apiClient.ts:35-49` unwraps the `{ data }` / `{ error }` envelope that `src/lib/http/response.ts` produces.

- `src/lib`
  Example files: `src/lib/auth/guards.ts`, `src/lib/validation/documentSchemas.ts`, `src/lib/http/response.ts`
  Cross-cutting boundaries: auth, validation, error classes, the Prisma client, shared domain types, and file storage.

- `src/services`
  Example files: `src/services/documentService.ts`, `src/services/extractionJobService.ts`
  Business logic. Each service is a factory (`makeXService()`) returning an object of async methods. Services repeat the permission check (`assertPermission(...)` is the first line of every actor-driven mutating method; `processNextQueuedJob()` takes no actor and relies on its caller — the `worker:run` route guard or the worker process itself), validate lifecycle transitions, open transactions, and write audit rows.

- `src/repositories`
  Example files: `src/repositories/documentRepository.ts`, `src/repositories/sessionRepository.ts`
  Prisma queries. Every function takes a `DatabaseExecutor` first (`src/lib/db.ts:39`), which is either the global client or a transaction client, so the same function works inside and outside `db.$transaction()`.

- `src/integrations`
  Example files: `src/integrations/extraction/demoDocumentExtractor.ts`, `src/integrations/exports/exportFactory.ts`
  Isolates downstream concerns. Both export adapters are pure functions that build a payload and a reference string; nothing is sent over the network.

- `src/workers`
  Example file: `src/workers/runExtractionWorker.ts`
  A polling entrypoint that calls the same `processNextQueuedJob()` used by `POST /api/admin/worker/run-once`.

- `prisma`
  Example files: `prisma/schema.prisma`, `prisma/seed.ts`
  Relational structure and local seed data. The schema is applied with `prisma db push`; there are no migration files.

## Architecture summary

- Auth is a server-side cookie session. The cookie holds a random UUID (`src/services/authService.ts:49`); the database stores only its SHA-256 hash (`authService.ts:24-26`, `:52-56`).
- RBAC is one map in `src/lib/auth/permissions.ts:15-23`, enforced twice: at the route by `requireApiSession(permission)` (`src/lib/auth/guards.ts:18-32`) and again inside services.
- Validation runs at the route boundary with Zod (`src/lib/http/request.ts:15-29`); Zod failures become `422` in `src/lib/http/response.ts:25-37`.
- Lifecycle transitions are centralized in the `transitions` table in `src/services/documentStatus.ts:15-22`.
- Ownership scoping for `VIEWER` is decided in `buildReadScope()` (`src/services/documentService.ts:26-31`) and applied in `buildDocumentWhereForScope()` (`src/repositories/documentRepository.ts:33-46`).
- Multi-tenancy is not included. The read-scope helper is the place a tenant filter would go.

## Request shape in one picture

```
component -> hook (useDocuments.ts) -> fetch /api/...
  -> route.ts: requireApiSession(permission)  [401/403]
  -> parseJsonBody / parseFormData (Zod)       [422]
  -> makeXService().method(actor, input)
       assertPermission (again)
       repository reads
       assertDocumentStatusTransition          [409]
       db.$transaction(repository writes)
       recordAuditLog (outside the transaction)
  -> jsonOk / jsonCreated  or  handleRouteError
```

## Five review findings worth knowing before you change anything

1. **Check-then-act outside the transaction.** `requestExtraction()` checks `hasOpenExtractionJob()` (`src/services/extractionJobService.ts:50-52`) and the status transition (`:54`) before opening the transaction at `:56`. Two concurrent requests can both pass the check and queue two jobs for one document. Nothing in the schema (`model ExtractionJob`) prevents it.
2. **Version numbers are read-then-incremented.** Both `processNextQueuedJob()` (`extractionJobService.ts:95`, `:107`) and `createCorrectedVersion()` (`src/services/extractionReviewService.ts:49`, `:78`) compute `latestVersion.versionNumber + 1` from a read made outside the transaction. The `@@unique([documentId, versionNumber])` constraint in `prisma/schema.prisma` turns a race into a Prisma unique-constraint error, which `handleRouteError()` reports as a generic `500` because it is neither a `ZodError` nor an `AppError` (`src/lib/http/response.ts:52-63`).
3. **The continuous worker dies on the first failed job.** `processNextQueuedJob()` records the failure and then rethrows (`extractionJobService.ts:153`). `runOnce()` does not catch, the `while (true)` loop in `main()` does not catch (`src/workers/runExtractionWorker.ts:34-37`), and `main().catch` calls `process.exit(1)` (`:40-43`).
4. **Export side effect happens before the database write.** `exportLatestApprovedVersion()` calls the adapter (`src/services/exportService.ts:55-62`) and only then records an `ExportRun` with status hard-coded to `SUCCEEDED` (`:64-79`). There is no code path that writes a `FAILED` or `PENDING` export run, although both enum values exist.
5. **Malformed JSON is a 500, not a 400.** `parseJsonBody()` calls `request.json()` (`src/lib/http/request.ts:19`), which throws a `SyntaxError` on a bad body. `handleRouteError()` does not recognize it, logs it, and returns `500 INTERNAL_SERVER_ERROR`.

Each is explored further, with exercises, in the learning docs.

## Exercises

- **Goal:** Confirm the four-step route shape. **Check:** In each of the five files under `src/app/api/documents/**/route.ts`, the first statement inside `try` is `await requireApiSession(...)`, and the `catch` block is exactly `return handleRouteError(error);`.
- **Goal:** Find every place a document status changes. **Check:** A search for `updateDocumentStatus(` under `src/services` returns calls in `extractionJobService.ts` (lines 57, 116, 140), `extractionReviewService.ts` (line 90), and `exportService.ts` (line 76), and each is inside a `db.$transaction` callback.
- **Goal:** Find the one status change that skips the transition table. **Check:** `processNextQueuedJob()` never calls `assertDocumentStatusTransition()`; it writes `READY_FOR_REVIEW` (line 116) and `FAILED` (line 140) directly.
