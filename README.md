# LedgerFlow

LedgerFlow is a production-style document processing pipeline built with Next.js, TypeScript, Prisma, PostgreSQL, Zod, Tailwind, and React Query. It supports uploading PDFs and images, queueing extraction jobs, reviewing and correcting structured outputs, versioning extracted data, and exporting approved versions to downstream adapters.

The project is intentionally backend-oriented. Requests move through explicit REST routes in `src/app/api`, auth and RBAC live in `src/lib/auth`, business rules live in `src/services`, and database access lives in `src/repositories`.

## Stack choices

- Next.js App Router for the web app and route handlers
- TypeScript across client, server, worker, and tests
- PostgreSQL + Prisma for schema clarity and service/repository teaching value
- Zod for request and data-boundary validation
- React Query for client-side API state over REST
- Custom cookie-session auth so auth flow stays explicit in code

## Why Prisma over Drizzle

This repo uses Prisma because `prisma/schema.prisma` is a strong learning artifact for a CRUD-heavy corporate product and because the generated client keeps repository code readable for juniors and mids. Drizzle would also work, but Prisma makes the entity model and relation graph easier to inspect quickly in a teaching repo like this.

## Why REST over tRPC

REST is the better fit here because this project is teaching request boundaries, worker reuse, and route-level guards. The trace from `src/components/...` to `src/hooks/useDocuments.ts` to `src/app/api/.../route.ts` to `src/services/...` is very visible.

## Auth model

This is a single-product app with explicit RBAC and no multi-tenancy in v1.

- `ADMIN`: full access
- `OPS`: upload, queue extraction, run worker, export
- `REVIEWER`: read and approve corrected versions
- `VIEWER`: read-only access to only documents they uploaded

## Local setup

1. Copy `.env.example` to `.env`.
2. Start PostgreSQL and ensure `DATABASE_URL` points to it.
3. Run `npm install`.
4. Run `npm run db:generate`.
5. Run `npm run db:push`.
6. Run `npm run db:seed`.
7. Run `npm run dev`.

Optional:

- `npm run worker` to poll queued jobs continuously
- `npm run worker:once` to process one queued job
- `npm run test`
- `npm run lint`

## Seeded users

- `admin@example.com / password123`
- `ops@example.com / password123`
- `reviewer@example.com / password123`
- `viewer@example.com / password123`

## Key folders

- `src/app` â€" pages and API routes
- `src/components` â€" client UI shells and forms
- `src/hooks` â€" React Query hooks that call REST routes
- `src/lib` â€" auth, validation, error handling, and shared types
- `src/services` â€" business logic and lifecycle rules
- `src/repositories` â€" Prisma-backed database access
- `src/integrations` â€" extraction and downstream export adapters
- `src/workers` â€" queued job entrypoint
- `docs/architecture` and `docs/learning` â€" code-anchored architecture and reading guides
