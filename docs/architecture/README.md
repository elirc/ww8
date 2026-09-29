# Architecture Overview

LedgerFlow is a single-product document processing pipeline. A user uploads a source file, an operator queues extraction, the worker creates a draft structured version, a reviewer approves a corrected version, and ops exports the latest approved version.

## Top-level layers

- `src/app`
  Example files: `src/app/api/documents/route.ts`, `src/app/(dashboard)/documents/page.tsx`
  This layer owns HTTP entrypoints and page routing. Route handlers stay thin and defer real work to services.

- `src/components`
  Example files: `src/components/documentDashboard.tsx`, `src/components/documentDetailClient.tsx`
  This layer owns interactive UI. Components call hooks; they do not own business rules.

- `src/hooks`
  Example files: `src/hooks/useDocuments.ts`, `src/hooks/apiClient.ts`
  This layer translates UI actions into REST calls and cache invalidation rules.

- `src/lib`
  Example files: `src/lib/auth/guards.ts`, `src/lib/validation/documentSchemas.ts`, `src/lib/http/response.ts`
  This layer holds cross-cutting boundaries: auth, validation, error handling, shared domain types, and storage helpers.

- `src/services`
  Example files: `src/services/documentService.ts`, `src/services/extractionJobService.ts`
  This is the business-logic layer. It owns lifecycle rules, permission checks, auditing, and orchestration across repositories and integrations.

- `src/repositories`
  Example files: `src/repositories/documentRepository.ts`, `src/repositories/sessionRepository.ts`
  This layer owns Prisma queries and is the only layer that should know query shape details.

- `src/integrations`
  Example files: `src/integrations/extraction/demoDocumentExtractor.ts`, `src/integrations/exports/exportFactory.ts`
  This layer isolates third-party or downstream-system concerns from the core domain logic.

- `src/workers`
  Example file: `src/workers/runExtractionWorker.ts`
  This layer provides an async processing entrypoint that reuses the same service logic as the web app.

- `prisma`
  Example files: `prisma/schema.prisma`, `prisma/seed.ts`
  This layer defines relational structure and local seed data.

## Architecture summary

- Auth is cookie-session based, resolved in `src/lib/auth/session.ts` and `src/services/authService.ts`.
- RBAC is centralized in `src/lib/auth/permissions.ts`.
- Validation is enforced at the route boundary in `src/lib/validation/*.ts`.
- Lifecycle transitions are centralized in `src/services/documentStatus.ts`.
- Ownership scoping for non-privileged users is enforced in `src/repositories/documentRepository.ts` via `buildDocumentWhereForScope()`.
- Multi-tenancy is not included in v1. The current ownership seam is intentionally explicit so tenant scoping can be added later without rewriting the entire app.
