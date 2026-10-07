# Testing Rationale

The Vitest suite is four files with five test cases, run in a Node environment over `src/**/*.test.ts` (`vitest.config.ts`). None touches a database, the filesystem, or a real HTTP server. This guide explains what each test protects, what it actually proves, and what it leaves uncovered. The tests were read, not run, while writing this guide.

## `src/app/api/documents/[documentId]/jobs/route.test.ts` - `returns 403 when a viewer tries to queue extraction`
**Why it matters:** Extraction is privileged and potentially expensive. A viewer who could queue jobs would break both RBAC and operations.
**How it works:** `vi.mock` replaces `@/lib/auth/guards` with a mock `requireApiSession` (`:4-8`) and replaces the job service with a stub (`:10-14`). The test makes the mock reject with an `AuthorizationError` (`:23-25`), imports the route (`:27`), calls `POST()` with a JSON body and a resolved `params` promise (`:29-40`), and asserts status 403 (`:42`).
**What it actually proves:** The route calls the guard before the service, and `handleRouteError()` maps `AuthorizationError` to 403.
**What it does not prove:** That `VIEWER` is excluded from `document:request-extraction`. The permission map in `src/lib/auth/permissions.ts` never runs, because the guard is mocked. If someone added `"VIEWER"` to `permissions.ts:18`, this test would still pass.
**Next test to write:** A unit test of `hasPermission("VIEWER", "document:request-extraction")` returning false — one line, no mocks — plus a table test over the whole map.

## `src/lib/validation/documentSchemas.test.ts` - `rejects a correction payload whose total does not equal the line-item sum`
**Why it matters:** Manual correction is the last human checkpoint before export. Inconsistent totals would reach downstream systems.
**How it works:** `manualCorrectionSchema.safeParse()` on a payload with one line item of 100 and `totalAmount: 999` (`:7-30`); asserts `success === false` (`:32`).
**What it actually proves:** The parse fails. It does not assert why: a payload broken in some other way (a malformed date, an empty `fields` array) would also make it pass. Checking `result.error.issues[0].path` equals `["extractedData", "totalAmount"]` would pin the reason.
**Next tests to write:** A positive case (a valid payload parses), the 0.01 tolerance boundary (`documentSchemas.ts:54`), and `dueDate: null` being accepted (`:33`).

## `src/services/documentStatus.test.ts` - `rejects a direct jump from UPLOADED to EXPORTED`
**Why it matters:** Lifecycle bugs are subtle and expensive; export before review breaks the workflow.
**How it works:** Calls `assertDocumentStatusTransition("UPLOADED", "EXPORTED")` and expects a throw containing "Invalid document status transition" (`:7-9`).
**What it actually proves:** One forbidden edge is forbidden.
**What it does not prove:** Anything about the other 35 ordered `(from, to)` pairs, including the six self-transitions. In particular, no test documents that `EXPORTED → EXPORTED` is allowed.
**Next test to write:** A table-driven test over all 36 `(from, to)` pairs of `documentStatuses`, with the expected answer derived by hand from the product rules rather than copied from the `transitions` object.

## `src/repositories/documentRepository.test.ts` - two cases
- `scopes viewer reads to the uploader id` (`:5-15`) and `does not add an uploader filter for privileged roles` (`:17-24`).
**Why they matter:** Ownership leaks are security incidents.
**How they work:** Both call the pure function `buildDocumentWhereForScope()` with a hand-built scope object and inspect the returned `where`.
**What they actually prove:** The helper adds `uploadedById` exactly when `canReadAllDocuments` is false.
**What they do not prove:** That `buildReadScope()` (`documentService.ts:26-31`) sets `canReadAllDocuments` correctly per role — that mapping is untested; that `listDocuments()` and `findDocumentDetail()` actually use the helper; or that a viewer gets 404 for someone else's id through the API.

## `tests/runtime-job-claim-contract.test.mjs` - three `node:test` cases
This file sits outside the Vitest suite: `vitest.config.ts` includes only `src/**/*.test.ts`, and no `package.json` script runs it. Its loader's header says to run it with `node --experimental-vm-modules --test <file>` (`tests/helpers/load-typescript.mjs:2`). The loader strips TypeScript types with `node:module`'s `stripTypeScriptTypes` (`:6`, `:38`) and evaluates the real `src/repositories/documentRepository.ts` in a `vm` context, with `@prisma/client` replaced by empty enum stubs (`runtime-job-claim-contract.test.mjs:7`).
- `job claim uses queued status predicate and increments attempts` (`:9-17`) — a fake `extractionJob.updateMany` records its arguments; the test asserts `where.id`, `where.status === "QUEUED"`, `data.status === "RUNNING"`, `data.attempts.increment === 1`, and that `startedAt` is a `Date`.
- `claim refusal is observable as zero count for a competing worker` (`:19-24`) — the fake returns `{ count: 0 }` and the function passes it through.
- `database error propagates without fabricating a successful claim` (`:28-32`) — a throwing fake makes `markJobRunning()` reject with the same error after one call.
**What they actually prove:** The repository function's contract with Prisma. They do not run `processNextQueuedJob()`, so the `count === 0 → return null` branch at `extractionJobService.ts:90-92` is still untested, and no real database or second worker is involved.

## Highest-value gaps

These are untested and each has a concrete failure mode in the code today:

1. **Concurrent queueing** — two `requestExtraction()` calls can create two open jobs (`extractionJobService.ts:50-65`). Needs a database-backed test.
2. **Worker failure path** — `processNextQueuedJob()` marks the job and document `FAILED` and rethrows (`:134-154`). A unit test with a throwing extractor would pin both the state change and the rethrow.
3. **Supersede on approval** — nothing asserts that a second approval leaves exactly one `APPROVED` version (`extractionReviewService.ts:71-73`).
4. **Export guard** — nothing asserts the 409 when no approved version exists (`exportService.ts:49-51`).
5. **Session expiry and revocation** — `findActiveSessionByTokenHash()` (`sessionRepository.ts:31-38`) is the only thing keeping logged-out tokens dead.
6. **Malformed JSON body** — documents today's 500 and protects a future fix (`request.ts:19`).

Because services import the global `db` directly, items 2–4 need either `vi.mock("@/lib/db")` with a fake Prisma client or a real test database. The second option also catches query-shape mistakes that mocks hide.

## Exercises

- **Goal:** Demonstrate the route test's blind spot without running anything. **Check:** `route.test.ts` never imports `@/lib/auth/permissions`, and the only occurrence of `VIEWER` is inside the error message string at `:24`.
- **Goal:** Count the coverage surface. **Check:** Of the six non-test files under `src/services`, only `documentStatus.ts` is exercised by a test; the route test replaces `extractionJobService` with a `vi.mock` stub (`route.test.ts:10-14`).
