# Load-Bearing Files

The files below carry the most correctness or security weight. For each: what it does, who calls it, what it calls, what breaks if it is wrong, what to watch for, and one exercise.

## src/lib/auth/guards.ts
- What it does: Resolves the current session and enforces a permission, for API routes (`requireApiSession()`, `:18-32`) and server pages (`requirePageSession()`, `:34-48`).
- What calls it: All seven API route files except `auth/login` and `auth/logout`; `src/app/(dashboard)/layout.tsx:21` and both dashboard pages.
- What it calls: `src/lib/auth/session.ts`, `src/services/authService.ts`, `src/lib/auth/permissions.ts`.
- What would break or become insecure if this file were wrong: Protected pages and routes become reachable without a valid session or the right role.
- What a junior engineer would likely miswrite here: Checking permissions after business logic has started, or trusting a role stored in the cookie.
- Watch for: `requireApiSession()` with no argument skips the permission check entirely; every current caller passes one.
- **Exercise — Goal:** Confirm guard-first ordering. **Check:** In every route that calls it, `requireApiSession(...)` is the first awaited call inside `try`, before `context.params` or body parsing.

## src/lib/http/response.ts and src/lib/http/request.ts
- What they do: `request.ts` parses JSON and form bodies through Zod (`:15-29`); `response.ts` maps errors to the HTTP envelope (`:24-64`).
- What calls them: Every API route.
- What they call: Zod, `NextResponse`, the error classes in `src/lib/errors.ts`.
- What would break if wrong: Inconsistent status codes; stack traces leaking to clients.
- What a junior engineer would likely miswrite here: Returning `error.message` for unknown errors.
- Watch for: `request.json()` failures and Prisma errors (for example a unique-constraint violation) are not mapped, so both become 500.
- **Exercise — Goal:** Map a Prisma conflict to 409. **Check:** Your change adds a branch to `handleRouteError()` for `Prisma.PrismaClientKnownRequestError` with code `P2002`, placed before the generic 500 at `:52-63`.

## src/lib/validation/documentSchemas.ts
- What it does: Upload, extraction-request, correction, and export validation, including the line-item total refinement (`:50-61`).
- What calls it: `src/app/api/documents/route.ts`, `.../jobs/route.ts`, `.../versions/route.ts`, `.../exports/route.ts`.
- What it calls: Zod and the enum arrays from `src/lib/types/domain.ts`.
- What would break if wrong: Inconsistent financial data gets approved and exported.
- What a junior engineer would likely miswrite here: Validating presence but not cross-field integrity.
- Watch for: No size cap on uploads (`:63-73`), MIME type taken from the client, `currency` accepts any 3 characters (`:35`).
- **Exercise — Goal:** Add a per-line check. **Check:** Your refinement adds an issue at path `["lineItems", i, "amount"]` when `|quantity * unitPrice - amount| > 0.01`, and the existing test in `documentSchemas.test.ts` still fails for the right reason.

## src/repositories/documentRepository.ts
- What it does: All document, job, version, and export queries, plus the ownership scope helper.
- What calls it: `documentService.ts`, `extractionJobService.ts`, `extractionReviewService.ts`, `exportService.ts`.
- What it calls: Prisma via the `DatabaseExecutor` passed in.
- What would break if wrong: Viewer isolation, job claiming, and version history.
- What a junior engineer would likely miswrite here: Forgetting the `status: "QUEUED"` predicate in `markJobRunning()` (`:284-286`), or using `update` instead of `updateMany` and losing the affected-row count.
- Watch for: `findDocumentById()` (`:226-230`) is unscoped; `listDocuments()` loads all versions per document (`:109-115`).
- **Exercise — Goal:** Confirm the claim cannot double-fire. **Check:** `markJobRunning()` uses `updateMany` with `where: { id: jobId, status: "QUEUED" }` and sets `status: "RUNNING"` in the same statement.

## src/services/extractionJobService.ts
- What it does: Queues jobs and processes them into draft versions.
- What calls it: `.../jobs/route.ts`, `src/app/api/admin/worker/run-once/route.ts`, `src/workers/runExtractionWorker.ts`.
- What it calls: `documentRepository.ts`, `documentStatus.ts`, `demoDocumentExtractor.ts`, `auditLogRepository.ts`.
- What would break if wrong: Duplicate processing, stuck jobs, wrong document states.
- What a junior engineer would likely miswrite here: Assuming the job read by `findQueuedJob()` is still unclaimed.
- Watch for: Open-job check outside the transaction (`:50-52`), version number computed outside the transaction (`:95`, `:107`), rethrow after recording failure (`:153`).
- **Exercise — Goal:** Make queueing atomic. **Check:** Your design either moves the open-job check inside the transaction with a row lock, or adds a database constraint (for example a partial unique index on `documentId` where status is `QUEUED` or `RUNNING`, which needs raw SQL because Prisma's schema language cannot express it).

## src/services/extractionReviewService.ts
- What it does: Creates corrected versions and keeps at most one `APPROVED` version per document.
- What calls it: `.../versions/route.ts`.
- What it calls: `documentRepository.ts`, `documentStatus.ts`, `auditLogRepository.ts`.
- What would break if wrong: Two approved versions at once, or document status detached from version status.
- What a junior engineer would likely miswrite here: Inserting the new approved version without superseding the old one.
- Watch for: A draft correction (`approve: false`) does not supersede, and the UI never sends it.
- **Exercise — Goal:** Prove "at most one approved" holds under the happy path. **Check:** `supersedeApprovedVersions()` runs before `createExtractionVersion()` in the same transaction callback (`:71-75`).

## src/services/exportService.ts
- What it does: Exports the latest approved version and records the run.
- What calls it: `.../exports/route.ts`.
- What it calls: `documentRepository.ts`, `exportFactory.ts`, `auditLogRepository.ts`, `documentStatus.ts`.
- What would break if wrong: Draft or stale data reaches downstream systems.
- What a junior engineer would likely miswrite here: Exporting the newest version rather than the newest approved one.
- Watch for: Adapter call before persistence; `SUCCEEDED` hard-coded (`:70`); repeat export allowed by the self-transition rule.
- **Exercise — Goal:** Design a failure-safe export. **Check:** Your sketch writes a `PENDING` run first, calls the adapter, then updates the run to `SUCCEEDED` or `FAILED` with `errorMessage` — using enum values that already exist in `prisma/schema.prisma`.

## src/services/documentStatus.ts
- What it does: Declares legal document transitions.
- What calls it: `extractionJobService.ts`, `extractionReviewService.ts`, `exportService.ts`. (`documentService.ts` does not, despite its header comment listing it.)
- What it calls: `src/lib/errors.ts`.
- What would break if wrong: Documents skip review before export.
- What a junior engineer would likely miswrite here: Free-form status assignment.
- Watch for: The worker bypasses the table entirely.
- **Exercise — Goal:** Fix the header drift. **Check:** The "What calls it" comment at `documentStatus.ts:4-5` names `documentService.ts`, which never imports this module.

## src/workers/runExtractionWorker.ts
- What it does: Runs the polling loop (`npm run worker`) or a single pass (`npm run worker:once`).
- What calls it: The two `package.json` scripts via `tsx`.
- What it calls: `src/services/extractionJobService.ts`.
- What would break if wrong: Background processing diverges from the API path or stops.
- What a junior engineer would likely miswrite here: Reimplementing processing logic in the worker.
- Watch for: No per-iteration error handling, no graceful shutdown, fixed 5-second interval.
- **Exercise — Goal:** Confirm reuse. **Check:** The file imports only `makeExtractionJobService` (`:12`).

## prisma/schema.prisma
- What it does: The persistent domain model.
- What calls it: `prisma generate` / `prisma db push`, and every repository through the generated client.
- What it calls: Nothing at runtime.
- What would break if wrong: Relationship integrity, enum boundaries, version uniqueness.
- What a junior engineer would likely miswrite here: Putting extracted data on `Document`.
- Watch for: `@@index([status, createdAt])` on `Document` has no matching query today.
- **Exercise — Goal:** Find the constraint that turns a race into an error. **Check:** `@@unique([documentId, versionNumber])` on `ExtractionVersion`.
