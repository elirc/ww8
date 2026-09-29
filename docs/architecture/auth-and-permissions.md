# Auth And Permissions

## Auth flow

Session creation starts in `src/app/api/auth/login/route.ts` where `POST()` parses credentials with `loginSchema` from `src/lib/validation/authSchemas.ts`. The route calls `makeAuthService().authenticate()` in `src/services/authService.ts`, which looks up the user through `findUserByEmail()` in `src/repositories/userRepository.ts`, verifies the password with `bcryptjs`, creates a hashed session row through `createSession()` in `src/repositories/sessionRepository.ts`, and returns the raw token so `writeSessionToken()` in `src/lib/auth/session.ts` can write the httpOnly cookie.

Session resolution happens in `src/lib/auth/guards.ts`. Both `requireApiSession()` and `requirePageSession()` read the cookie with `readSessionToken()` from `src/lib/auth/session.ts` and then call `makeAuthService().getSessionFromToken()`. That service hashes the raw token and resolves the active session through `findActiveSessionByTokenHash()` in `src/repositories/sessionRepository.ts`.

Logout runs through `src/app/api/auth/logout/route.ts`, which calls `makeAuthService().logout()` and then `clearSessionToken()` in `src/lib/auth/session.ts`.

## RBAC

The permission matrix is centralized in `src/lib/auth/permissions.ts` under the `permissions` object. `assertPermission()` throws `AuthorizationError` from `src/lib/errors.ts` if the user role does not match the required permission.

Examples:

- `document:create` allows `ADMIN`, `OPS`, and `REVIEWER`
- `document:request-extraction` allows `ADMIN` and `OPS`
- `document:review` allows `ADMIN` and `REVIEWER`
- `document:export` allows `ADMIN` and `OPS`
- `worker:run` allows `ADMIN` and `OPS`

Routes enforce those permissions at the edge:

- `src/app/api/documents/route.ts` checks `document:read` in `GET()` and `document:create` in `POST()`
- `src/app/api/documents/[documentId]/jobs/route.ts` checks `document:request-extraction`
- `src/app/api/documents/[documentId]/versions/route.ts` checks `document:review`
- `src/app/api/documents/[documentId]/exports/route.ts` checks `document:export`
- `src/app/api/admin/worker/run-once/route.ts` checks `worker:run`

Page-level access is also enforced server-side:

- `src/app/(dashboard)/layout.tsx` calls `requirePageSession("document:read")`
- `src/app/(dashboard)/documents/page.tsx` and `src/app/(dashboard)/documents/[documentId]/page.tsx` both reuse that same session source instead of trusting the client

## Ownership isolation

This repo does not implement multi-tenancy in v1. Instead, it uses explicit ownership scoping for `VIEWER` users so the app still demonstrates a real data-isolation boundary.

The ownership rule is applied in `src/services/documentService.ts` by `buildReadScope()`, which sets `canReadAllDocuments` to `false` for `VIEWER`. That scope is enforced in the repository by `buildDocumentWhereForScope()` in `src/repositories/documentRepository.ts`, which injects `uploadedById: scope.actorUserId` into read queries when the caller is not privileged.

That means:

- `ADMIN`, `OPS`, and `REVIEWER` can read all documents
- `VIEWER` can only read documents they uploaded

The direct repository-level scoping is important because UI-only filtering would not protect the underlying API.

## What would change to add multi-tenancy later

To add org/tenant isolation without a rewrite:

- Add `tenantId` to `User`, `Document`, `ExtractionJob`, `ExtractionVersion`, `ExportRun`, and `AuditLog` in `prisma/schema.prisma`
- Extend `SessionUser` in `src/lib/types/domain.ts` to carry `tenantId`
- Replace `buildReadScope()` in `src/services/documentService.ts` with a tenant-aware scope object
- Update `buildDocumentWhereForScope()` in `src/repositories/documentRepository.ts` so every tenant-owned query adds `tenantId`
- Separate tenant RBAC from platform RBAC in `src/lib/auth/permissions.ts`

The important design win is that the repository scope helper already exists, so tenant filters can be introduced there instead of scattered across the UI.
