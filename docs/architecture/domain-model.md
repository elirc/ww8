# Domain Model

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Document : uploads
  User ||--o{ ExtractionJob : requests
  User ||--o{ ExtractionVersion : creates
  User ||--o{ ExportRun : requests
  User ||--o{ AuditLog : performs
  Document ||--o{ ExtractionJob : queues
  Document ||--o{ ExtractionVersion : versions
  Document ||--o{ ExportRun : exports
  Document ||--o{ AuditLog : tracks
  ExtractionJob ||--o{ ExtractionVersion : produces
  ExtractionVersion ||--o{ ExportRun : exports
  ExtractionVersion ||--o{ ExtractionVersion : derives
```

## Entities

## User
- Schema/model file: `prisma/schema.prisma` â€" `model User`
- Primary service file: `src/services/authService.ts` â€" `authenticate()`, `getSessionFromToken()`
- Notes: Users carry role information used by `src/lib/auth/permissions.ts`.

## Session
- Schema/model file: `prisma/schema.prisma` â€" `model Session`
- Primary service file: `src/services/authService.ts` â€" `authenticate()`, `logout()`
- Notes: Sessions are server-side records keyed by a hashed token, not JWTs.

## Document
- Schema/model file: `prisma/schema.prisma` â€" `model Document`
- Primary service file: `src/services/documentService.ts` â€" `createDocument()`, `getDocumentDetailForActor()`
- Notes: Document `status` tracks the high-level pipeline lifecycle.

## ExtractionJob
- Schema/model file: `prisma/schema.prisma` â€" `model ExtractionJob`
- Primary service file: `src/services/extractionJobService.ts` â€" `requestExtraction()`, `processNextQueuedJob()`
- Notes: Jobs model async extraction work and provide retry/attempt metadata.

## ExtractionVersion
- Schema/model file: `prisma/schema.prisma` â€" `model ExtractionVersion`
- Primary service file: `src/services/extractionReviewService.ts` â€" `createCorrectedVersion()`
- Also produced by: `src/services/extractionJobService.ts` â€" `processNextQueuedJob()`
- Notes: This table is the versioned source of truth for structured document output.

## ExportRun
- Schema/model file: `prisma/schema.prisma` â€" `model ExportRun`
- Primary service file: `src/services/exportService.ts` â€" `exportLatestApprovedVersion()`
- Notes: Export runs record the payload and downstream reference used for traceability.

## AuditLog
- Schema/model file: `prisma/schema.prisma` â€" `model AuditLog`
- Primary service file: write calls originate from `src/services/documentService.ts`, `src/services/extractionJobService.ts`, `src/services/extractionReviewService.ts`, and `src/services/exportService.ts`
- Notes: Audit logging is intentionally server-owned and not optional.
