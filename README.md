# LedgerFlow

LedgerFlow is a backend-oriented document processing pipeline built with Next.js 16 (App Router), TypeScript, Prisma 6, PostgreSQL, Zod 4, Tailwind 4, and TanStack React Query 5 (versions from `package.json`). A user uploads a PDF or image, an operator queues an extraction job, a worker turns the job into a draft structured "invoice" version, a reviewer approves a corrected version, and an operator exports the latest approved version to one of two downstream adapters.

The extraction step is a deterministic stub: `runDemoDocumentExtractor()` in `src/integrations/extraction/demoDocumentExtractor.ts:26-70` never opens the uploaded file. It derives an invoice number from the file name (`deriveInvoiceNumber()`, lines 21-24) and returns a hard-coded vendor, dates, and two line items. Treat the project as a study of request boundaries, RBAC, lifecycle rules, and versioning — not of OCR.

Requests move through explicit REST routes in `src/app/api`, auth and RBAC live in `src/lib/auth`, business rules live in `src/services`, and database access lives in `src/repositories`.

## Stack choices

- Next.js App Router for pages and route handlers (`src/app`)
- TypeScript across client, server, worker, and tests
- PostgreSQL + Prisma (`prisma/schema.prisma`, seven models, seven enums)
- Zod for request and data-boundary validation (`src/lib/validation/*.ts`)
- React Query for client-side API state over REST (`src/hooks/useDocuments.ts`)
- Custom cookie-session auth with hashed tokens (`src/services/authService.ts`)
- Vitest with V8 coverage (`vitest.config.ts`; `npm run test` is `vitest run --coverage`)

## Why Prisma over Drizzle

`prisma/schema.prisma` reads as a compact map of the domain: `User`, `Session`, `Document`, `ExtractionJob`, `ExtractionVersion`, `ExportRun`, and `AuditLog`, plus enums for every status. Repository functions in `src/repositories/documentRepository.ts` stay short because the generated client handles `include`, `orderBy`, and relation loading. Drizzle would also work; the trade-off chosen here is readability of the schema and repository code over SQL-level control.

## Why REST over tRPC

The project teaches request boundaries, so each action has its own route file. The trace from a component (`src/components/documentDetailClient.tsx`) to a hook (`src/hooks/useDocuments.ts`) to a route (`src/app/api/documents/[documentId]/jobs/route.ts`) to a service (`src/services/extractionJobService.ts`) is visible file by file. The same service is reused by a non-HTTP caller, the worker in `src/workers/runExtractionWorker.ts`.

## Auth model

Single-product app, explicit RBAC, no multi-tenancy. The authoritative map is `permissions` in `src/lib/auth/permissions.ts:15-23`:

| Permission | ADMIN | OPS | REVIEWER | VIEWER |
| --- | --- | --- | --- | --- |
| `document:read` | yes | yes | yes | yes |
| `document:create` (upload) | yes | yes | yes | no |
| `document:request-extraction` | yes | yes | no | no |
| `document:review` (create/approve versions) | yes | no | yes | no |
| `document:export` | yes | yes | no | no |
| `worker:run` | yes | yes | no | no |
| `session:read` | yes | yes | yes | yes |

Read scope is a second rule on top of the map: `buildReadScope()` in `src/services/documentService.ts:26-31` lets every role except `VIEWER` read all documents, and restricts `VIEWER` to documents where `uploadedById` equals their own id. Because `VIEWER` lacks `document:create`, a viewer can never upload anything through the API, so in practice a viewer sees an empty list unless their role was changed after they uploaded. That behaviour is analysed in `docs/architecture/auth-and-permissions.md`.

## Local setup

There is no `.env.example` in this repository, and `.gitignore` ignores every `.env*` file. Create `.env` yourself. The variables the code reads are:

| Variable | Read in | Default when unset |
| --- | --- | --- |
| `DATABASE_URL` | `prisma/schema.prisma` datasource, `src/lib/db.ts:18-23` | `src/lib/db.ts` falls back to `postgresql://postgres:postgres@localhost:5432/document_pipeline?schema=public`; the Prisma CLI has no fallback |
| `SESSION_COOKIE_NAME` | `src/lib/auth/session.ts:17-19` | `document_pipeline_session` |
| `SESSION_TTL_HOURS` | `src/lib/auth/session.ts:21-23` | `12` |
| `UPLOAD_ROOT` | `src/lib/storage/fileStorage.ts:15-23` | `<cwd>/storage/uploads` |

Then:

1. Start PostgreSQL and point `DATABASE_URL` at it.
2. `npm install`
3. `npm run db:generate` (runs `prisma generate`)
4. `npm run db:push` (runs `prisma db push`; there is no `prisma/migrations` directory)
5. `npm run db:seed` (runs `tsx prisma/seed.ts`)
6. `npm run dev`

Optional scripts from `package.json`:

- `npm run worker` — polls for queued jobs every 5 seconds (`src/workers/runExtractionWorker.ts:34-37`)
- `npm run worker:once` — processes at most one queued job and exits
- `npm run test` — Vitest with coverage over `src/**/*.test.ts` (the files under `tests/` are not included; see `docs/learning/testing-rationale.md`)
- `npm run lint` — ESLint

None of these commands were run while writing this guide; the descriptions come from reading `package.json` and the source.

## Seeded users

`prisma/seed.ts:7-29` upserts four users, all with the password `password123` (bcrypt cost 10):

- `admin@example.com` (ADMIN)
- `ops@example.com` (OPS)
- `reviewer@example.com` (REVIEWER)
- `viewer@example.com` (VIEWER)

It also creates one `Document` titled "Seeded sample invoice" owned by the admin (`prisma/seed.ts:35-50`). Its `storagePath` points at `storage/uploads/sample-invoice-1001.pdf`, but the seed never writes that file. Nothing reads the file back either, so the pipeline still works for that row.

The login page pre-fills `admin@example.com` / `password123` (`src/app/(auth)/login/page.tsx:24-25`) and lists all four accounts on screen. That is a demo convenience to remove before any shared deployment.

## Key folders

- `src/app` — pages and API routes
- `src/components` — client UI shells and forms
- `src/hooks` — React Query hooks that call REST routes
- `src/lib` — auth, validation, error handling, storage, and shared types
- `src/services` — business logic and lifecycle rules
- `src/repositories` — Prisma-backed database access
- `src/integrations` — extraction stub and downstream export adapters
- `src/workers` — queued job entrypoint
- `docs/architecture` and `docs/learning` — code-anchored architecture and reading guides
- `tests` — a dependency-free `node:test` contract test for the job claim (`tests/runtime-job-claim-contract.test.mjs`) and its TypeScript loader (`tests/helpers/load-typescript.mjs`); not part of `npm run test`
- `astraupskill` — a short lab on the extraction job claim that accompanies the `tests` folder

## Where to start reading

1. `docs/architecture/README.md` — layers and the five most important review findings.
2. `docs/learning/guided-reading-path.md` — a 15-step path through the code, each with a checkable exercise.
3. `docs/learning/flow-traces.md` — end-to-end traces with file:line anchors.
4. `docs/learning/testing-rationale.md` — what the four test files actually prove, and what they do not.

## Known limitations (verified in code)

- The extractor is a stub (see above), and uploaded bytes are never read after being written.
- There is no retry policy: a failed job stays `FAILED`; retrying means queueing a new job, which starts with `attempts = 0` (`src/repositories/documentRepository.ts:256-268`).
- When a job fails, `processNextQueuedJob()` rethrows (`src/services/extractionJobService.ts:153`). In continuous mode that rejection escapes the `while (true)` loop, so the worker process exits (`src/workers/runExtractionWorker.ts:34-43`).
- Audit rows are written after, and outside, the transactions they describe, so a crash between the two loses the audit event.
- Several exports are unused: `useSessionQuery()` (`src/hooks/useSession.ts:18`), `getDocumentOrThrow()` (`src/services/documentService.ts:82`), `findUserById()` (`src/repositories/userRepository.ts:20`), and four schemas in `src/lib/validation/documentSchemas.ts:75-112`.
