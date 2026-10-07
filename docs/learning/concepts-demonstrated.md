# Concepts Demonstrated

Each concept has a primary location, a secondary location, what goes wrong without it, and where this codebase itself falls short.

## Service layer
Where to look: `src/services/documentService.ts:51-80` — `createDocument()` orchestrates storage, persistence, and auditing without exposing Prisma to the route.
Also see: `src/services/extractionJobService.ts:80-155` for a workflow-heavy service with a claim step, an external call, a transaction, and a failure branch.
Risk if wrong: Business rules leak into routes and components, become inconsistent, and are hard to test.
Gap here: Services are factories that import `db` directly (`documentService.ts:13`), so they cannot be unit-tested without mocking the module. Only `makeAuthService()` takes injectable dependencies, and only for the clock (`authService.ts:28-33`).

## Repository pattern
Where to look: `src/repositories/documentRepository.ts:122-208` — `findDocumentDetail()` owns the include tree and the mapping to the `DocumentDetail` DTO; `:33-46` owns the scoping rule.
Also see: `src/repositories/sessionRepository.ts` for a small, focused repository.
Risk if wrong: Query shape, includes, and scoping rules get duplicated and drift apart.
Gap here: `listDocuments()` loads every version of every document just to compute two numbers (`documentRepository.ts:109-115` has no `take`), so the list query grows with total version count.

## Transaction-aware executor
Where to look: `src/lib/db.ts:39` — `type DatabaseExecutor = PrismaClient | Prisma.TransactionClient`.
Also see: `src/services/exportService.ts:64-79`, where `createExportRun(transaction, ...)` and `updateDocumentStatus(transaction, ...)` share one transaction.
Risk if wrong: Repository functions hard-wired to the global client cannot participate in a transaction, so multi-row changes become non-atomic.
Gap here: The audit write after each transaction uses the global `db`, so it is outside the atomic unit (for example `exportService.ts:81`).

## Zod validation boundary
Where to look: `src/lib/validation/documentSchemas.ts:28-61` — `extractionPayloadSchema` with its cross-field `superRefine`; `:85-89` — `manualCorrectionSchema`.
Also see: `src/app/api/documents/[documentId]/versions/route.ts:25`, where the schema runs before the service.
Risk if wrong: Invalid extracted data enters the system and breaks review or export later.
Gap here: The same schema is not applied to the extractor's output (`extractionJobService.ts:96-101`) or to JSON read back from the database (`exportService.ts:60`), so only human-entered data is validated.

## Auth/session flow
Where to look: `src/services/authService.ts:36-68` — `authenticate()` creates a hashed session record; `:70-87` — `getSessionFromToken()` resolves it.
Also see: `src/lib/auth/session.ts:30-40` for the cookie flags.
Risk if wrong: Sessions survive logout, or a database leak exposes usable tokens.
Gap here: No login throttling, no expired-session cleanup.

## Role-based access control
Where to look: `src/lib/auth/permissions.ts:15-37` — the `permissions` map and `assertPermission()`.
Also see: `src/lib/auth/guards.ts:18-32`, where routes apply the map, and the service-level re-checks (for example `exportService.ts:40`).
Risk if wrong: Read-only users can trigger exports, queue jobs, or approve data.
Gap here: The UI duplicates the map with hard-coded role comparisons (`documentDetailClient.tsx:64`, `reviewVersionForm.tsx:129`) instead of calling `hasPermission()`, so the two can drift.

## Status and state transitions
Where to look: `src/services/documentStatus.ts:15-37` — the `transitions` table and `assertDocumentStatusTransition()`.
Also see: `src/services/extractionReviewService.ts:68` and `src/services/exportService.ts:53` for callers.
Risk if wrong: Documents skip review and go straight to export.
Gap here: The worker writes `READY_FOR_REVIEW` and `FAILED` without consulting the table (`extractionJobService.ts:116`, `:140`), and the self-transition early return (`documentStatus.ts:28-30`) silently allows repeat exports.

## Optimistic job claim
Where to look: `src/repositories/documentRepository.ts:281-295` — `markJobRunning()` updates only `where { id, status: "QUEUED" }` and returns a count.
Also see: `src/services/extractionJobService.ts:87-92`, which treats `count === 0` as "someone else got it", and `tests/runtime-job-claim-contract.test.mjs`, which pins the `where`/`data` arguments of the claim against a fake Prisma client.
Risk if wrong: Two workers process the same job and create two versions.
Gap here: No lease or heartbeat. A job whose worker dies stays `RUNNING` forever.

## Audit logging
Where to look: `src/repositories/auditLogRepository.ts:15-27` — `recordAuditLog()`.
Also see: the six call sites listed in `docs/architecture/domain-model.md` under AuditLog.
Risk if wrong: Privileged actions lose traceability.
Gap here: Writes are not in the same transaction as the change, and there is no read path for audit data.

## Background job design
Where to look: `src/workers/runExtractionWorker.ts:14-43` — `runOnce()` and the polling loop.
Also see: `src/services/extractionJobService.ts:80` — `processNextQueuedJob()`, shared with `src/app/api/admin/worker/run-once/route.ts:20`.
Risk if wrong: Async work diverges from the synchronous path.
Gap here: The loop has no error handling (`runExtractionWorker.ts:34-37`), so one failed job ends the process, and it processes at most one job per 5-second tick.

## Integration boundary
Where to look: `src/integrations/extraction/demoDocumentExtractor.ts:26-70` — `runDemoDocumentExtractor()`.
Also see: `src/integrations/exports/exportFactory.ts:32-44` for the destination switch.
Risk if wrong: Provider behaviour leaks into the domain and becomes hard to replace.
Gap here: The factory's `default` branch silently falls back to ERP JSON (`exportFactory.ts:41-42`). With a closed union type a `never` check would make a forgotten destination a compile error instead.

## Ownership-based data isolation
Where to look: `src/services/documentService.ts:26-31` — `buildReadScope()`.
Also see: `src/repositories/documentRepository.ts:33-46` — `buildDocumentWhereForScope()`.
Risk if wrong: One viewer reads another viewer's documents.
Gap here: Viewers cannot upload, so the scope always yields nothing for them; write paths bypass the scope with `findDocumentById()`.

## Multi-tenancy seam, intentionally not implemented
Where to look: `docs/architecture/auth-and-permissions.md`, section "What would change to add multi-tenancy later".
Also see: `src/repositories/documentRepository.ts:33-46`, the natural place to add a tenant filter.
Risk if wrong: Tenant logic gets bolted on in scattered places and leaks data.

## Exercises

- **Goal:** Prove the transaction executor pattern is used consistently. **Check:** Every exported function in `src/repositories/documentRepository.ts` except `buildDocumentWhereForScope()` takes `database: DatabaseExecutor` as its first parameter.
- **Goal:** Find which payload sources skip `extractionPayloadSchema`. **Check:** Its only reference outside its own definition is `documentSchemas.ts:88` inside `manualCorrectionSchema`; no file under `src/services` or `src/integrations` imports it, so extractor output and stored JSON are never validated.
- **Goal:** Replace the factory default with an exhaustiveness check. **Check:** Your change makes `exportFactory.ts` fail to type-check if a third value is added to `exportDestinations` in `src/lib/types/domain.ts:47`.
