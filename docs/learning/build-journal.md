# Build Journal

## Stage 1 - Product framing
- Built: The high-level product shape for a document intake, extraction, review, versioning, and export pipeline.
- Decision: Single-product app with explicit ownership scoping instead of full multi-tenancy.
- Why: The requirements called for strong auth and permissions, but not necessarily tenant complexity. A viewer ownership boundary in `src/services/documentService.ts` and `src/repositories/documentRepository.ts` still demonstrates data isolation without bloating v1.

## Stage 2 - Stack decision
- Built: Next.js + React + TypeScript + Prisma + PostgreSQL + Tailwind + Zod + React Query + REST.
- Decision: Prisma over Drizzle, REST over tRPC.
- Why: `prisma/schema.prisma` is a strong teaching artifact, and REST makes the request path from `src/components` to `src/app/api` to `src/services` easier to trace.

## Stage 3 - Domain model and schema
- Built: `prisma/schema.prisma` and `prisma/seed.ts`.
- Decision: Keep extracted data in `ExtractionVersion` instead of `Document`.
- Why: Versioned extracted output is a core requirement, and stronger engineers separate mutable workflow state from immutable historical records.

## Stage 4 - Auth and authorization
- Built: `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/auth/guards.ts`, `src/services/authService.ts`.
- Decision: Custom cookie sessions instead of a larger auth framework.
- Why: This repo is teaching explicit backend boundaries, and the auth flow is easier to inspect directly in code.

## Stage 5 - Service and repository boundaries
- Built: `src/repositories/*.ts`, `src/services/*.ts`, `src/integrations/*`.
- Decision: Put lifecycle rules in services and raw query shape in repositories.
- Why: This is the core separation-of-concerns move that keeps React components and route handlers reviewable.

## Stage 6 - UI and request wiring
- Built: `src/components/*`, `src/hooks/*`, dashboard pages, and API routes.
- Decision: Client-side data fetching with React Query instead of burying all state in server components.
- Why: The app needs interactive mutation flows, and React Query makes cache invalidation visible in `src/hooks/useDocuments.ts`.

## Stage 7 - Async workflow
- Built: `src/workers/runExtractionWorker.ts` and `src/services/extractionJobService.ts`.
- Decision: Reuse the same service path for worker processing and admin-triggered run-once requests.
- Why: Stronger engineers avoid a second implementation of the same workflow.

## Stage 8 - Testing and docs
- Built: focused tests in `src/**/*.test.ts` plus architecture/learning docs under `docs/`.
- Decision: Test the highest-risk boundaries instead of trying to snapshot the whole app.
- Why: The most important failures here are permission leaks, invalid payloads, illegal transitions, and ownership leaks.

## Major decision log

### Decision: No multi-tenancy in v1
- Why it matters: Tenant boundaries affect every query, permission check, and data model.
- Options:
  - Full org multi-tenancy now: realistic for SaaS, but adds major complexity to every query and doc.
  - Single-product app with owner scoping: simpler while still demonstrating isolation.
  - No isolation at all: fastest, but unrealistic and unsafe.
- Choice: Single-product app with explicit owner scoping.
- Why this choice won: The requirements did not require tenants, but they did require auth, permissions, and data isolation patterns.
- What junior/mid/senior engineers notice:
  - Junior: "Viewer can only see their own docs."
  - Mid: "The scope is decided in `src/services/documentService.ts` and enforced in `src/repositories/documentRepository.ts`."
  - Senior: "This creates a clean seam for future tenant filters without rewriting the whole stack."

### Decision: Prisma over Drizzle
- Why it matters: The ORM shapes schema readability, query ergonomics, and onboarding.
- Options:
  - Prisma: clear schema DSL, generated client, strong teaching artifact.
  - Drizzle: lighter and very explicit SQL composition, but more ceremony for this repo's teaching goals.
  - Raw SQL helpers: maximum control, minimum approachability for the target audience.
- Choice: Prisma.
- Why this choice won: The repo needs a readable relational model and approachable repository code more than it needs lower-level SQL control.
- What junior/mid/senior engineers notice:
  - Junior: "The schema is easy to read."
  - Mid: "Repository queries stay concise."
  - Senior: "The generated client lowers incidental complexity so the service layer stays the focus."

### Decision: REST over tRPC
- Why it matters: Request boundaries shape how clearly auth, validation, and services can be traced.
- Options:
  - REST: explicit routes, easy worker/admin reuse, clear docs.
  - tRPC: strong type coupling across client/server, but hides some HTTP boundary lessons.
  - Server actions only: simple in small apps, weaker for explicit API design.
- Choice: REST.
- Why this choice won: The teaching value of explicit route files is higher for this project than the convenience of an RPC layer.
- What junior/mid/senior engineers notice:
  - Junior: "I can find the route for each action."
  - Mid: "Validation and permissions happen in the same predictable place."
  - Senior: "The API boundary is reusable for workers, integrations, and non-React clients."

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
  - `prisma/schema.prisma`: `ExtractionVersion` and `ExportRun` relations are correct around the middle of the file
  - `src/lib/auth/permissions.ts`: role map matches product intent near the top of the file
  - `src/services/authService.ts`: session tokens are hashed before persistence around `hashToken()` and `authenticate()`
- One thing a junior reviewer would approve without questioning that a stronger reviewer would flag: Storing raw session tokens in the `Session` table.

### Slice 2 - Repository and service boundaries for documents and lifecycle rules
- Purpose in one sentence: Add the service/repository split and lifecycle state machine.
- Novel logic files:
  - `src/repositories/documentRepository.ts`
  - `src/repositories/auditLogRepository.ts`
  - `src/services/documentService.ts`
  - `src/services/documentStatus.ts`
  - `src/services/extractionJobService.ts`
- Reviewer should verify:
  - `src/repositories/documentRepository.ts`: viewer scoping in `buildDocumentWhereForScope()` near the top
  - `src/services/documentStatus.ts`: transition table covers only legal states
  - `src/services/extractionJobService.ts`: optimistic claim logic around `markJobRunning()` usage
- One thing a junior reviewer would approve without questioning that a stronger reviewer would flag: Querying documents by id without ownership scoping for viewers.

### Slice 3 - Review, export, and integration adapters
- Purpose in one sentence: Add corrected version approval and downstream export paths.
- Novel logic files:
  - `src/services/extractionReviewService.ts`
  - `src/services/exportService.ts`
  - `src/integrations/extraction/demoDocumentExtractor.ts`
  - `src/integrations/exports/exportFactory.ts`
  - `src/integrations/exports/erpJsonExporter.ts`
  - `src/integrations/exports/warehouseCsvExporter.ts`
- Reviewer should verify:
  - `src/services/extractionReviewService.ts`: approved versions are superseded before new approval
  - `src/services/exportService.ts`: export requires `findLatestApprovedVersion()`
  - `src/integrations/exports/exportFactory.ts`: adapter switch stays isolated from service logic
- One thing a junior reviewer would approve without questioning that a stronger reviewer would flag: Exporting the latest version even if it is only a draft.

### Slice 4 - API routes and authenticated dashboard shell
- Purpose in one sentence: Expose the backend flows through explicit REST routes and protected pages.
- Novel logic files:
  - `src/app/api/auth/login/route.ts`
  - `src/app/api/documents/route.ts`
  - `src/app/api/documents/[documentId]/jobs/route.ts`
  - `src/app/api/documents/[documentId]/versions/route.ts`
  - `src/app/api/documents/[documentId]/exports/route.ts`
  - `src/app/(dashboard)/layout.tsx`
- Reviewer should verify:
  - Each route performs auth before service calls
  - `src/app/(dashboard)/layout.tsx` calls `requirePageSession()` server-side
  - `src/lib/http/response.ts` handles known errors consistently
- One thing a junior reviewer would approve without questioning that a stronger reviewer would flag: Moving permission checks into components instead of enforcing them in routes.

### Slice 5 - Client hooks, forms, worker trigger, and focused tests
- Purpose in one sentence: Add interactive UI, async workflow entrypoints, and guardrail tests.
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
  - `src/hooks/useDocuments.ts`: mutations invalidate both list and detail cache prefixes
  - `src/components/reviewVersionForm.tsx`: full payload is resubmitted on approval
  - `src/workers/runExtractionWorker.ts`: worker reuses `makeExtractionJobService()`
- One thing a junior reviewer would approve without questioning that a stronger reviewer would flag: A review form that only submits changed fields and silently drops the rest of the extracted payload.

