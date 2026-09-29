# Concepts Demonstrated

## Service layer
Where to look: `src/services/documentService.ts` â€" `createDocument()` orchestrates storage, persistence, and auditing without exposing Prisma details to the route.
Also see: `src/services/extractionJobService.ts` for a more workflow-heavy service.
Risk if wrong: Business rules leak into routes and components, making them inconsistent and hard to test.

## Repository pattern
Where to look: `src/repositories/documentRepository.ts` â€" `findDocumentDetail()` and `buildDocumentWhereForScope()` own query shape and data scoping.
Also see: `src/repositories/sessionRepository.ts` for a smaller focused repository.
Risk if wrong: Query shape, includes, and scoping rules get duplicated and drift apart.

## Zod validation boundary
Where to look: `src/lib/validation/documentSchemas.ts` â€" `manualCorrectionSchema` and `extractionPayloadSchema`.
Also see: `src/app/api/documents/[documentId]/versions/route.ts` where the schema runs before service logic.
Risk if wrong: Invalid extracted data enters the system and causes downstream export or review failures.

## Auth/session flow
Where to look: `src/services/authService.ts` â€" `authenticate()` creates hashed session records and `getSessionFromToken()` resolves the current user.
Also see: `src/lib/auth/session.ts` for cookie reads/writes.
Risk if wrong: Users can stay authenticated after logout or session tokens can be leaked server-side.

## Role-based access control
Where to look: `src/lib/auth/permissions.ts` â€" `assertPermission()` and the `permissions` map.
Also see: `src/lib/auth/guards.ts` where those permissions are applied consistently to routes and pages.
Risk if wrong: Read-only users can trigger exports, queue jobs, or approve data.

## Status and state transitions
Where to look: `src/services/documentStatus.ts` â€" `assertDocumentStatusTransition()`.
Also see: `src/services/extractionReviewService.ts` and `src/services/exportService.ts` for callers.
Risk if wrong: Documents can skip review and move straight to export.

## Audit logging
Where to look: `src/repositories/auditLogRepository.ts` â€" `recordAuditLog()`.
Also see: `src/services/documentService.ts`, `src/services/extractionJobService.ts`, `src/services/extractionReviewService.ts`, and `src/services/exportService.ts` for the events being recorded.
Risk if wrong: Operational changes become hard to investigate and privileged actions lose traceability.

## Background job design
Where to look: `src/workers/runExtractionWorker.ts` â€" `runOnce()` and the polling loop.
Also see: `src/services/extractionJobService.ts` â€" `processNextQueuedJob()` for the real work.
Risk if wrong: Async work diverges from the synchronous code path and produces different outcomes.

## Integration boundary
Where to look: `src/integrations/extraction/demoDocumentExtractor.ts` â€" `runDemoDocumentExtractor()`.
Also see: `src/integrations/exports/exportFactory.ts` for downstream adapters.
Risk if wrong: External provider behavior leaks into the domain layer and becomes difficult to replace.

## Ownership-based data isolation
Where to look: `src/services/documentService.ts` â€" `buildReadScope()`.
Also see: `src/repositories/documentRepository.ts` â€" `buildDocumentWhereForScope()` applies the actual query filter.
Risk if wrong: One viewer can read another viewer's documents.

## Multi-tenancy seam, intentionally not implemented
Where to look: `docs/architecture/auth-and-permissions.md` â€" section "What would change to add multi-tenancy later".
Also see: `src/repositories/documentRepository.ts` because that is the future insertion point for tenant filters.
Risk if wrong: Teams later bolt on tenant logic in scattered places and create data-leak risk.
