# Domain Model

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Document : uploads
  User ||--o{ ExtractionJob : requests
  User ||--o{ ExtractionVersion : creates
  User ||--o{ ExtractionVersion : reviews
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

All models live in `prisma/schema.prisma`. Ids are `cuid()` strings. The TypeScript mirror of every enum lives in `src/lib/types/domain.ts:12-48` as `as const` arrays; those arrays feed the Zod schemas, so a new enum value has to be added in both places.

## Entities

## User
- Schema/model file: `prisma/schema.prisma` — `model User`
- Primary service file: `src/services/authService.ts` — `authenticate()`, `getSessionFromToken()`
- Fields that matter: `email` (`@unique`), `passwordHash` (bcrypt), `role` (`UserRole`: `ADMIN`, `OPS`, `REVIEWER`, `VIEWER`).
- Notes: The role is read from this row on every request (via the session's `include: { user: true }`), and is the only input to `hasPermission()` in `src/lib/auth/permissions.ts:27-29`. Users cannot be created through the app; only `prisma/seed.ts` creates them. All user relations from business tables use `onDelete: Restrict`, so a user with any document, job, version, export, or audit row cannot be deleted.

## Session
- Schema/model file: `prisma/schema.prisma` — `model Session`
- Primary service file: `src/services/authService.ts` — `authenticate()`, `logout()`
- Fields that matter: `tokenHash` (`@unique`, SHA-256 hex), `expiresAt`, `revokedAt` (nullable).
- Notes: Server-side records keyed by a hashed token, not JWTs. A session is "active" when `revokedAt` is null and `expiresAt > now` (`src/repositories/sessionRepository.ts:31-38`). Sessions cascade-delete with their user.

## Document
- Schema/model file: `prisma/schema.prisma` — `model Document`
- Primary service file: `src/services/documentService.ts` — `createDocument()`, `getDocumentDetailForActor()`
- Fields that matter: `status` (`DocumentStatus`), `uploadedById`, `storagePath`, `sourceFilename`, `mimeType`.
- Notes: `status` is the coarse pipeline state. Legal moves are listed in `src/services/documentStatus.ts:15-22`:

| From | Allowed to |
| --- | --- |
| `UPLOADED` | `PROCESSING`, `FAILED` |
| `PROCESSING` | `READY_FOR_REVIEW`, `FAILED` |
| `READY_FOR_REVIEW` | `APPROVED`, `PROCESSING`, `FAILED` |
| `APPROVED` | `EXPORTED`, `PROCESSING` |
| `EXPORTED` | `PROCESSING` |
| `FAILED` | `PROCESSING` |

`assertDocumentStatusTransition()` returns early when `from === to` (`documentStatus.ts:28-30`). That makes self-transitions always legal, which matters: an `EXPORTED` document can be exported again (EXPORTED → EXPORTED), and an `APPROVED` document can receive another approved correction. Nothing in the code path that sets `PROCESSING → READY_FOR_REVIEW` or `PROCESSING → FAILED` (the worker) consults this table at all — see `extractionJobService.ts:116` and `:140`.

Indexes: `@@index([uploadedById, createdAt])` supports the viewer-scoped list; `@@index([status, createdAt])` exists, but no query in `src/repositories` filters documents by status.

## ExtractionJob
- Schema/model file: `prisma/schema.prisma` — `model ExtractionJob`
- Primary service file: `src/services/extractionJobService.ts` — `requestExtraction()`, `processNextQueuedJob()`
- Fields that matter: `status` (`QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`), `attempts` (default 0), `startedAt`, `completedAt`, `errorMessage`, `extractorVersion`.
- Notes: A job is the database-backed queue item. `markJobRunning()` (`src/repositories/documentRepository.ts:281-295`) claims it with `updateMany where { id, status: "QUEUED" }` and increments `attempts`. Because nothing ever moves a job back to `QUEUED`, `attempts` can only be 0 or 1 in practice; a "retry" is a brand-new job created by another `POST .../jobs` after the document reaches `FAILED`. `CANCELLED` is declared but never written. A job stuck in `RUNNING` (worker killed mid-extraction) blocks new jobs forever, because `hasOpenExtractionJob()` treats `RUNNING` as open (`documentRepository.ts:243-254`) and nothing times it out.

## ExtractionVersion
- Schema/model file: `prisma/schema.prisma` — `model ExtractionVersion`
- Primary service file: `src/services/extractionReviewService.ts` — `createCorrectedVersion()`
- Also produced by: `src/services/extractionJobService.ts` — `processNextQueuedJob()`
- Fields that matter: `versionNumber` (unique per document via `@@unique([documentId, versionNumber])`), `source` (`AUTOMATED` / `MANUAL_CORRECTION`), `status` (`DRAFT` / `APPROVED` / `SUPERSEDED`), `extractedData` (JSON), `parentVersionId` (self-relation "VersionLineage"), `extractionJobId` (nullable).
- Notes: This table is the versioned record of structured output; the `Document` row never holds extracted fields. Rows are only ever inserted, except for one update: `supersedeApprovedVersions()` flips `APPROVED` → `SUPERSEDED` (`documentRepository.ts:349-362`). Automated versions are `DRAFT` with no parent; manual corrections point at a parent and are `APPROVED` when `approve` is true (the UI always sends `true`, `src/components/reviewVersionForm.tsx:55`). `extractedData` is `Json` in the database and is cast, not re-validated, when read (`documentRepository.ts:181`, `src/services/exportService.ts:60`).

## ExportRun
- Schema/model file: `prisma/schema.prisma` — `model ExportRun`
- Primary service file: `src/services/exportService.ts` — `exportLatestApprovedVersion()`
- Fields that matter: `destination` (`ERP_JSON` / `DATA_WAREHOUSE_CSV`), `status` (`PENDING` / `SUCCEEDED` / `FAILED`), `externalReference`, `exportedPayload` (JSON copy of what was "sent"), `extractionVersionId` (`onDelete: Restrict`).
- Notes: The run stores the exact payload, so you can reconstruct what downstream received. Only `SUCCEEDED` is ever written (`exportService.ts:70`). The external reference is deterministic — `erp-<documentId>-<versionNumber>` or `warehouse-<documentId>-<versionNumber>` (`src/integrations/exports/erpJsonExporter.ts:23`, `warehouseCsvExporter.ts:48`) — so re-exporting the same version produces a second run with the same reference.

## AuditLog
- Schema/model file: `prisma/schema.prisma` — `model AuditLog`
- Writer: `recordAuditLog()` in `src/repositories/auditLogRepository.ts:15-27`
- Events written: `document.created` (`documentService.ts:65-73`), `document.extraction_requested` (`extractionJobService.ts:67-75`), `document.extraction_completed` (`:119-127`), `document.extraction_failed` (`:143-151`), `document.version_created` (`extractionReviewService.ts:95-104`), `document.exported` (`exportService.ts:81-89`).
- Notes: Audit logging is server-side, but not atomic with the change it records: every call above runs after its transaction commits, on the global `db` client. Logins, logouts, and failed permission checks are not audited. Worker events are attributed to the user who requested the job (`actorId: queuedJob.requestedById`), not to the worker. No route reads audit rows.

## Exercises

- **Goal:** Find where a job's `attempts` could ever exceed 1. **Check:** The only writer of `attempts` is `markJobRunning()` (`documentRepository.ts:289-291`), whose `where` requires `status: "QUEUED"`; search `src` for any update that sets a job's status back to `QUEUED` — there is none.
- **Goal:** Explain why `ExportRun.extractionVersionId` uses `Restrict` while `ExtractionVersion.documentId` uses `Cascade`. **Check:** In `prisma/schema.prisma`, `ExtractionVersion.document` and `ExportRun.document` both declare `onDelete: Cascade`, while `ExportRun.extractionVersion` declares `onDelete: Restrict` — so a version that has been exported cannot be deleted on its own. (Whether a whole-document delete succeeds depends on the order PostgreSQL applies the two cascades; no code path deletes documents, so this is untested.)
- **Goal:** Locate the cast that trusts stored JSON. **Check:** `exportService.ts:60` casts `approvedVersion.extractedData as DocumentExtractionPayload` without calling `extractionPayloadSchema`.
