# Build Journal

This journal reconstructs the build order and the reasoning behind it. The stages are inferred from the code's layering; the repository has a single snapshot commit, so there is no git history to confirm the actual order. Each stage ends with what a reviewer should look at in the code today.

## Stage 1 - Product framing
- Built: The product shape — intake, extraction, review, versioning, export.
- Decision: Single-product app with explicit ownership scoping instead of multi-tenancy.
- Why: The goal was to demonstrate auth, permissions, and data isolation without tenant complexity. The viewer ownership boundary lives in `buildReadScope()` (`src/services/documentService.ts:26-31`) and `buildDocumentWhereForScope()` (`src/repositories/documentRepository.ts:33-46`).
- Look at today: The boundary works mechanically, but `VIEWER` cannot upload (`src/lib/auth/permissions.ts:17`), so a viewer has nothing of their own to see. See `docs/architecture/auth-and-permissions.md`, "The scope that never matches".

## Stage 2 - Stack decision
- Built: Next.js 16 + React 19 + TypeScript + Prisma 6 + PostgreSQL + Tailwind 4 + Zod 4 + React Query 5 + REST.
- Decision: Prisma over Drizzle, REST over tRPC.
- Why: `prisma/schema.prisma` is a readable domain map, and REST makes the path from `src/components` to `src/app/api` to `src/services` traceable file by file.
- Look at today: Zod 4 syntax is used (`z.email()` in `src/lib/validation/authSchemas.ts:15`), but `documentSchemas.ts:56` still uses the older `z.ZodIssueCode.custom` constant form. Check the Zod 4 migration notes before the next upgrade.

## Stage 3 - Domain model and schema
- Built: `prisma/schema.prisma` and `prisma/seed.ts`.
- Decision: Keep extracted data in `ExtractionVersion` instead of `Document`.
- Why: Versioned output is a core requirement; separating mutable workflow state (`Document.status`) from historical records (`ExtractionVersion` rows) makes approval and audit possible.
- Look at today: Versions are insert-only except for the `APPROVED → SUPERSEDED` flip in `supersedeApprovedVersions()` (`documentRepository.ts:349-362`). `@@unique([documentId, versionNumber])` is the only thing that stops two concurrent writers from creating the same version number.

## Stage 4 - Auth and authorization
- Built: `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/auth/guards.ts`, `src/services/authService.ts`.
- Decision: Custom cookie sessions instead of an auth framework.
- Why: Every step — hash the token (`authService.ts:24-26`), store the hash (`:52-56`), set an httpOnly cookie (`session.ts:30-40`), resolve it (`sessionRepository.ts:27-43`) — is visible in under 300 lines across five files.
- Look at today: There is no login rate limiting and no session cleanup. Unknown emails skip bcrypt (`authService.ts:39-41`), creating a timing signal.

## Stage 5 - Service and repository boundaries
- Built: `src/repositories/*.ts`, `src/services/*.ts`, `src/integrations/*`.
- Decision: Lifecycle rules in services, query shape in repositories, and a `DatabaseExecutor` parameter on every repository function (`src/lib/db.ts:39`) so the same function works inside `db.$transaction()`.
- Why: Keeps route handlers and components reviewable, and lets services compose repository calls into one transaction.
- Look at today: Reads that decide what to write (open-job check, latest version number) run before the transaction opens. See `docs/architecture/README.md`, findings 1 and 2.

## Stage 6 - UI and request wiring
- Built: `src/components/*`, `src/hooks/*`, dashboard pages, and API routes.
- Decision: Client-side data fetching with React Query instead of server-component data loading.
- Why: The detail page has several mutations that each need to refresh the same data. `src/hooks/useDocuments.ts` keeps that visible: every mutation invalidates `["documents"]`, which as a prefix also covers `["documents", documentId]`.
- Look at today: `useRunWorkerMutation()` invalidates `["documents"]` twice (`useDocuments.ts:118-119`), a harmless copy-paste slip. The review form's `JSON.parse(lineItemsJson)` (`src/components/reviewVersionForm.tsx:63`) throws inside the submit handler on invalid JSON, so the user gets no error message.

## Stage 7 - Async workflow
- Built: `src/workers/runExtractionWorker.ts` and `src/services/extractionJobService.ts`.
- Decision: Reuse the same service path for the polling worker and the admin `run-once` route.
- Why: One implementation of the workflow means one set of rules.
- Look at today: The job queue is the `ExtractionJob` table itself, polled every 5 seconds (`runExtractionWorker.ts:36`). The optimistic claim (`documentRepository.ts:281-295`) is correct, but a failed job rethrows and stops the continuous worker, and a crashed worker leaves a job stuck in `RUNNING`, which blocks the document forever.

## Stage 8 - Testing and docs
- Built: four test files under `src/**/*.test.ts` (five test cases) plus the docs under `docs/`.
- Decision: Test the highest-risk boundaries instead of snapshotting the app.
- Why: The most expensive failures here are permission leaks, invalid payloads, illegal transitions, and ownership leaks.
- Look at today: All four test files are pure unit tests with no database. The route test mocks `requireApiSession` itself, so it does not exercise the permission map. See `docs/learning/testing-rationale.md`.

## Major decision log

### Decision: No multi-tenancy in v1
- Why it matters: Tenant boundaries affect every query, permission check, and data model.
- Options:
  - Full org multi-tenancy now: realistic for SaaS, but adds complexity to every query.
  - Single-product app with owner scoping: simpler while still demonstrating isolation.
  - No isolation at all: fastest, but unrealistic.
- Choice: Single-product app with explicit owner scoping.
- Why this choice won: Auth, permissions, and an isolation pattern were required; tenants were not.
- What junior/mid/senior engineers notice:
  - Junior: "Viewers can only see their own documents."
  - Mid: "The scope is decided in `documentService.ts` and enforced in `documentRepository.ts`; write paths use the unscoped `findDocumentById()`."
  - Senior: "Viewers can't upload, so the scoped role owns nothing. The seam is good; the rule attached to it needs a product decision."

### Decision: Prisma over Drizzle
- Why it matters: The ORM shapes schema readability, query ergonomics, and onboarding.
- Options:
  - Prisma: schema DSL, generated client.
  - Drizzle: lighter, explicit SQL composition.
  - Raw SQL helpers: maximum control, least approachable.
- Choice: Prisma.
- Why this choice won: The repo values a readable relational model and short repository code over SQL control.
- What junior/mid/senior engineers notice:
  - Junior: "The schema is easy to read."
  - Mid: "Repository queries stay concise, and `updateMany` gives a count for the optimistic claim."
  - Senior: "Prisma's unique-constraint error (`P2002`) needs explicit mapping to a 409; right now it falls through to a 500."

### Decision: REST over tRPC
- Why it matters: Request boundaries shape how clearly auth, validation, and services can be traced.
- Options:
  - REST: explicit routes, easy worker/admin reuse.
  - tRPC: end-to-end types, but hides the HTTP boundary lessons.
  - Server actions only: simple, weaker for explicit API design.
- Choice: REST.
- Why this choice won: Explicit route files teach more here than an RPC layer would.
- What junior/mid/senior engineers notice:
  - Junior: "I can find the route for each action."
  - Mid: "Validation and permissions happen in the same place in every route."
  - Senior: "The client-side types in `src/lib/types/domain.ts` are hand-maintained and not checked against responses, so the type safety tRPC would give is replaced by convention."

## PR Slices

### Slice 1 - Schema, auth skeleton, and shared domain contracts
- Purpose in one sentence: Create the domain language, persistence model, and session/RBAC foundation.
- Novel logic files:
  - `prisma/schema.prisma`
  - `prisma/seed.ts`
  - `src/lib/types/domain.ts`
  - `src/lib/auth/session.ts`
  - `src/lib/auth/permissions.ts`
  - `src/services/authService.ts`
- Reviewer should verify:
  - `prisma/schema.prisma`: `ExtractionVersion` has `@@unique([documentId, versionNumber])` and `ExportRun.extractionVersion` uses `onDelete: Restrict`.
  - `src/lib/auth/permissions.ts:15-23`: the role map matches product intent — and notice that `VIEWER` lacks `document:create`.
  - `src/services/authService.ts:24-26`, `:52-56`: tokens are hashed before persistence.
- What a junior reviewer would approve that a stronger reviewer would flag: Storing raw session tokens in the `Session` table.

### Slice 2 - Repository and service boundaries for documents and lifecycle rules
- Purpose in one sentence: Add the service/repository split and the lifecycle state machine.
- Novel logic files:
  - `src/repositories/documentRepository.ts`
  - `src/repositories/auditLogRepository.ts`
  - `src/services/documentService.ts`
  - `src/services/documentStatus.ts`
  - `src/services/extractionJobService.ts`
- Reviewer should verify:
  - `documentRepository.ts:33-46`: viewer scoping in `buildDocumentWhereForScope()`.
  - `documentStatus.ts:15-22`: the transition table, including the self-transition early return at `:28-30`.
  - `extractionJobService.ts:87-92`: the optimistic claim result is checked.
- What a junior reviewer would approve that a stronger reviewer would flag: The open-job check at `extractionJobService.ts:50-52` sits outside the transaction at `:56`, so it is a check-then-act race.

### Slice 3 - Review, export, and integration adapters
- Purpose in one sentence: Add corrected-version approval and downstream export paths.
- Novel logic files:
  - `src/services/extractionReviewService.ts`
  - `src/services/exportService.ts`
  - `src/integrations/extraction/demoDocumentExtractor.ts`
  - `src/integrations/exports/exportFactory.ts`
  - `src/integrations/exports/erpJsonExporter.ts`
  - `src/integrations/exports/warehouseCsvExporter.ts`
- Reviewer should verify:
  - `extractionReviewService.ts:71-73`: approved versions are superseded in the same transaction as the new approval.
  - `exportService.ts:47-51`: export requires `findLatestApprovedVersion()`.
  - `warehouseCsvExporter.ts:32-45`: CSV cells are joined with `,` and not quoted or escaped.
- What a junior reviewer would approve that a stronger reviewer would flag: The export adapter runs (`exportService.ts:55-62`) before the run is recorded, and the run is hard-coded `SUCCEEDED` (`:70`). With a real network adapter, a failure after sending would leave no record.

### Slice 4 - API routes and authenticated dashboard shell
- Purpose in one sentence: Expose the flows through REST routes and protected pages.
- Novel logic files:
  - `src/app/api/auth/login/route.ts`
  - `src/app/api/documents/route.ts`
  - `src/app/api/documents/[documentId]/jobs/route.ts`
  - `src/app/api/documents/[documentId]/versions/route.ts`
  - `src/app/api/documents/[documentId]/exports/route.ts`
  - `src/app/(dashboard)/layout.tsx`
- Reviewer should verify:
  - Each route performs auth before parsing or service calls.
  - `src/app/(dashboard)/layout.tsx:21` calls `requirePageSession()` server-side.
  - `src/lib/http/response.ts:24-64` handles known errors consistently.
- What a junior reviewer would approve that a stronger reviewer would flag: `parseJsonBody()` (`src/lib/http/request.ts:19`) lets a malformed body become a 500.

### Slice 5 - Client hooks, forms, worker trigger, and focused tests
- Purpose in one sentence: Add interactive UI, async entrypoints, and guardrail tests.
- Novel logic files:
  - `src/hooks/useDocuments.ts`
  - `src/components/documentDashboard.tsx`
  - `src/components/documentDetailClient.tsx`
  - `src/components/reviewVersionForm.tsx`
  - `src/workers/runExtractionWorker.ts`
  - `src/app/api/documents/[documentId]/jobs/route.test.ts`
  - `src/lib/validation/documentSchemas.test.ts`
  - `src/services/documentStatus.test.ts`
  - `src/repositories/documentRepository.test.ts`
- Reviewer should verify:
  - `useDocuments.ts`: mutations invalidate the `["documents"]` prefix.
  - `reviewVersionForm.tsx:53-78`: the full payload is resubmitted, with confidence values forced to 1 (`:64-72`).
  - `runExtractionWorker.ts:15-16`: the worker reuses `makeExtractionJobService()`.
- What a junior reviewer would approve that a stronger reviewer would flag: The continuous worker loop has no try/catch, so one failed job exits the process.

## Exercises

- **Goal:** Verify the "single snapshot commit" claim before trusting any stage order. **Check:** `git log --oneline` in this repository shows one commit ("Back up Desktop workspace snapshot").
- **Goal:** Confirm the review form discards reviewer confidence. **Check:** `reviewVersionForm.tsx:64-72` hard-codes `overall: 1` and four fields at confidence 1, regardless of the base version's `confidenceSummary`.
