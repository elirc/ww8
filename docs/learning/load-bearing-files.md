# Load-Bearing Files

## src/lib/auth/guards.ts
- What it does: Resolves the current session and enforces permissions for both pages and APIs.
- What calls it: `src/app/(dashboard)/layout.tsx`, `src/app/api/documents/route.ts`, `src/app/api/documents/[documentId]/jobs/route.ts`, and other API routes.
- What it calls: `src/lib/auth/session.ts`, `src/services/authService.ts`, `src/lib/auth/permissions.ts`.
- What would break or become insecure if this file were wrong: Protected pages and routes could become reachable without a valid session or correct role.
- What a junior engineer would likely miswrite here: Doing permission checks after business logic already started.

## src/lib/validation/documentSchemas.ts
- What it does: Defines upload, review, and export validation with a critical financial consistency refinement.
- What calls it: `src/app/api/documents/route.ts`, `src/app/api/documents/[documentId]/versions/route.ts`, `src/app/api/documents/[documentId]/exports/route.ts`.
- What it calls: Zod only.
- What would break or become insecure if this file were wrong: Invalid or internally inconsistent extracted data could enter the system and later be exported.
- What a junior engineer would likely miswrite here: Validating field presence but not cross-field integrity.

## src/repositories/documentRepository.ts
- What it does: Owns document, job, version, export, and ownership-scoped query logic.
- What calls it: `src/services/documentService.ts`, `src/services/extractionJobService.ts`, `src/services/extractionReviewService.ts`, `src/services/exportService.ts`.
- What it calls: Prisma via `src/lib/db.ts`.
- What would break or become insecure if this file were wrong: Viewer data isolation, lifecycle queries, and version histories would all become unreliable.
- What a junior engineer would likely miswrite here: Forgetting to include `uploadedById` for scoped reads or forgetting to order versions/jobs correctly.

## src/services/extractionJobService.ts
- What it does: Queues extraction jobs and processes them into draft versions.
- What calls it: `src/app/api/documents/[documentId]/jobs/route.ts`, `src/workers/runExtractionWorker.ts`, `src/app/api/admin/worker/run-once/route.ts`.
- What it calls: `src/repositories/documentRepository.ts`, `src/services/documentStatus.ts`, `src/integrations/extraction/demoDocumentExtractor.ts`, `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: Duplicate processing, inconsistent job states, and incorrect document lifecycle transitions.
- What a junior engineer would likely miswrite here: Reading a queued job and assuming it is still unclaimed without an optimistic update.

## src/services/extractionReviewService.ts
- What it does: Creates corrected versions and ensures only one approved version stays current.
- What calls it: `src/app/api/documents/[documentId]/versions/route.ts`.
- What it calls: `src/repositories/documentRepository.ts`, `src/services/documentStatus.ts`, `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: Multiple approved versions could exist, or document state could become detached from version state.
- What a junior engineer would likely miswrite here: Approving a new version without superseding the previous one.

## src/services/exportService.ts
- What it does: Exports only the latest approved version through a downstream adapter and records the export.
- What calls it: `src/app/api/documents/[documentId]/exports/route.ts`.
- What it calls: `src/repositories/documentRepository.ts`, `src/integrations/exports/exportFactory.ts`, `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: Draft or stale data could leak to downstream systems.
- What a junior engineer would likely miswrite here: Exporting whichever version is newest rather than whichever version is approved.

## src/services/documentStatus.ts
- What it does: Declares legal document lifecycle transitions.
- What calls it: `src/services/extractionJobService.ts`, `src/services/extractionReviewService.ts`, `src/services/exportService.ts`.
- What it calls: `src/lib/errors.ts`.
- What would break or become insecure if this file were wrong: Documents could skip mandatory operational steps like review before export.
- What a junior engineer would likely miswrite here: Treating status changes as free-form string assignments.

## src/workers/runExtractionWorker.ts
- What it does: Runs the queued-job processing loop.
- What calls it: `npm run worker`, `npm run worker:once`.
- What it calls: `src/services/extractionJobService.ts`.
- What would break or become insecure if this file were wrong: Background processing would diverge from API-driven behavior.
- What a junior engineer would likely miswrite here: Reimplementing business logic in the worker instead of calling the service.

## prisma/schema.prisma
- What it does: Defines the persistent domain model and relations.
- What calls it: Prisma generate/build tooling and every repository through the generated client.
- What it calls: None at runtime, but it shapes the generated Prisma client.
- What would break or become insecure if this file were wrong: Relationship integrity, enum boundaries, and lifecycle persistence would all drift.
- What a junior engineer would likely miswrite here: Putting extracted data directly on `Document` instead of using a version table.
