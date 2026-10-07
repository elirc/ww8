# Auth And Permissions

## Auth flow

### Login

1. `src/app/api/auth/login/route.ts:20` — `POST()` parses the body with `parseJsonBody(request, loginSchema)`. `loginSchema` (`src/lib/validation/authSchemas.ts:14-17`) requires a valid email and a password of at least 8 characters.
2. `:22` calls `makeAuthService().authenticate(input)` in `src/services/authService.ts:36-68`.
3. `authService.ts:37` looks the user up with `findUserByEmail()`; the repository lower-cases the email before querying (`src/repositories/userRepository.ts:14-18`).
4. Unknown email → `AuthenticationError("Invalid email or password")` at `:39-41`. Wrong password (bcrypt `compare()` at `:43`) → the same error at `:45-47`. The identical message avoids telling the caller which half was wrong.
5. On success `:49` generates a raw token with `crypto.randomUUID()`, `:50` computes `expiresAt` from `getSessionTtlHours()`, and `:52-56` stores a `Session` row whose `tokenHash` is the SHA-256 hex of the raw token (`hashToken()`, `:24-26`).
6. Back in the route, `:24` calls `writeSessionToken()` (`src/lib/auth/session.ts:30-40`), which sets an `httpOnly`, `sameSite: "lax"` cookie, `secure` only when `NODE_ENV === "production"`, with an `expires` equal to the session expiry.
7. The route returns `200` with `{ data: { user } }`. The raw token is never put in the response body.

### Session resolution

Both guards in `src/lib/auth/guards.ts` do the same three things: read the cookie (`readSessionToken()`, `session.ts:25-28`), resolve it (`getSessionFromToken()`, `authService.ts:70-87`), then optionally check a permission.

- `requireApiSession()` (`guards.ts:18-32`) throws `AuthenticationError` (401) when there is no session.
- `requirePageSession()` (`guards.ts:34-48`) calls `redirect("/login")` instead (`:40`).
- Both call `assertPermission()` when a permission is passed (`:27-29`, `:43-45`). On a page, a failed permission check throws `AuthorizationError` rather than redirecting, so it surfaces as a server error page, not a friendly message.

`findActiveSessionByTokenHash()` (`src/repositories/sessionRepository.ts:27-43`) only matches rows where `revokedAt` is `null` and `expiresAt` is in the future (`:31-38`). The user row is loaded with `include: { user: true }`, so the role comes from the database on every request — changing a user's role takes effect on their next request without a new login.

### Logout

`src/app/api/auth/logout/route.ts:16-27` reads the cookie, calls `authService.logout(token)` (`authService.ts:89-95`), which sets `revokedAt` on the matching unrevoked session with `updateMany` (`sessionRepository.ts:45-58`), and then deletes the cookie (`session.ts:42-45`). Logout does not require a valid session: an unknown token simply revokes nothing.

## RBAC

The permission matrix is the `permissions` object in `src/lib/auth/permissions.ts:15-23`. `hasPermission()` (`:27-29`) is a membership test; `assertPermission()` (`:31-37`) throws `AuthorizationError` (403, code `FORBIDDEN`, defined in `src/lib/errors.ts:30-34`).

| Permission | Roles | Enforced at route | Re-checked in service |
| --- | --- | --- | --- |
| `document:read` | ADMIN, OPS, REVIEWER, VIEWER | `api/documents/route.ts:20`, `api/documents/[documentId]/route.ts:22` | `documentService.ts:36`, `:41` |
| `document:create` | ADMIN, OPS, REVIEWER | `api/documents/route.ts:32` | `documentService.ts:52` |
| `document:request-extraction` | ADMIN, OPS | `api/documents/[documentId]/jobs/route.ts:23` | `extractionJobService.ts:43` |
| `document:review` | ADMIN, REVIEWER | `api/documents/[documentId]/versions/route.ts:23` | `extractionReviewService.ts:42` |
| `document:export` | ADMIN, OPS | `api/documents/[documentId]/exports/route.ts:23` | `exportService.ts:40` |
| `worker:run` | ADMIN, OPS | `api/admin/worker/run-once/route.ts:18` | none — `processNextQueuedJob()` takes no actor |
| `session:read` | all four | `api/session/route.ts:17` | n/a |

Page-level access is enforced server-side too: `src/app/(dashboard)/layout.tsx:21`, `src/app/(dashboard)/documents/page.tsx:16`, and `src/app/(dashboard)/documents/[documentId]/page.tsx:20` each call `requirePageSession("document:read")`. Because the layout already resolves the session, each dashboard page load does two identical session lookups (layout + page).

The client also hides controls by role — `documentDetailClient.tsx:64`, `:73`, `:82` for ADMIN/OPS buttons, `reviewVersionForm.tsx:129-131` for ADMIN/REVIEWER, `uploadDocumentForm.tsx:23-25` hides upload from VIEWER — but those checks are presentation only.

## Ownership isolation

The read scope is computed by `buildReadScope()` (`src/services/documentService.ts:26-31`): `canReadAllDocuments` is `actor.role !== "VIEWER"`. `buildDocumentWhereForScope()` (`src/repositories/documentRepository.ts:33-46`) adds `uploadedById: scope.actorUserId` to the `where` clause when `canReadAllDocuments` is false (`:39-44`). Both `listDocuments()` (`:94-120`) and `findDocumentDetail()` (`:122-208`) use it, so a viewer asking for someone else's document by id gets `null` → `NotFoundError` → `404`, not `403`. Returning 404 avoids confirming that the id exists.

### The scope that never matches

Combine the two rules: `VIEWER` is the only role that is scoped, and `VIEWER` is also the only role without `document:create`. A viewer therefore cannot upload through `POST /api/documents`, so no document can have `uploadedById` equal to a viewer's id — unless a user uploaded while holding another role and was later demoted. With the seed data, the viewer account always sees an empty list. The isolation boundary is real code, but the product rule it implements ("viewers see their own uploads") is unreachable as configured. Either viewers should be allowed to upload, or the scope should be defined by something else (an assignment table, a team, a tenant).

### Where the scope is not applied

The write-side services fetch documents with the unscoped `findDocumentById()` (`documentRepository.ts:226-230`): `extractionJobService.ts:44`, `extractionReviewService.ts:43`, `exportService.ts:41`. This is safe today only because every role allowed to call those services also has `canReadAllDocuments === true`. If a scoped role were ever granted, say, `document:review`, it could act on any document id. A safer pattern is to route every document lookup through the scoped helper.

### What the detail endpoint reveals

`findDocumentDetail()` returns `storagePath` (`documentRepository.ts:158`), and the detail page prints it (`documentDetailClient.tsx:59`). It also returns each version creator's and reviewer's role. Exposing server filesystem layout to every reader is unnecessary.

## Session-hardening gaps

- No rate limiting or lockout on `POST /api/auth/login`.
- Timing difference: an unknown email returns before any bcrypt work (`authService.ts:39-41`), while a known email pays for `compare()` (`:43`). Response time can reveal which emails exist.
- `getSessionTtlHours()` is `Number(process.env.SESSION_TTL_HOURS ?? 12)` (`session.ts:21-23`). A non-numeric value yields `NaN`, and `new Date(NaN)` is an Invalid Date passed to Prisma at `authService.ts:50-55`.
- Sessions are never cleaned up. Expired and revoked rows stay in `Session` forever; the `@@index([expiresAt])` in the schema would support a cleanup job that does not exist.
- There is no "log out everywhere": `revokeSessionByTokenHash()` revokes only the current token.

## What would change to add multi-tenancy later

- Add `tenantId` to `User`, `Document`, `ExtractionJob`, `ExtractionVersion`, `ExportRun`, and `AuditLog` in `prisma/schema.prisma`, and add it to the existing composite indexes (`@@index([uploadedById, createdAt])`, `@@index([status, createdAt])`).
- Extend `SessionUser` in `src/lib/types/domain.ts:77-82` to carry `tenantId`, and populate it in `getSessionFromToken()` (`authService.ts:81-86`).
- Replace `buildReadScope()` with a tenant-aware scope and make `buildDocumentWhereForScope()` always add `tenantId`.
- Route the write-side lookups (`findDocumentById()` callers listed above) through the scoped helper — otherwise tenant isolation would cover reads but not writes.
- Scope `findQueuedJob()` (`documentRepository.ts:270-279`) or keep the worker deliberately global.
- Separate tenant RBAC from platform RBAC in `src/lib/auth/permissions.ts`.

## Exercises

- **Goal:** Prove role changes apply without re-login. **Check:** `getSessionFromToken()` builds the returned user from `session.user.*` (`authService.ts:81-86`), and `findActiveSessionByTokenHash()` includes `user: true` (`sessionRepository.ts:39-41`); no role is stored on `Session` in `prisma/schema.prisma`.
- **Goal:** Find the route whose permission is not re-checked in a service. **Check:** `src/app/api/admin/worker/run-once/route.ts:18` guards `worker:run`, and `processNextQueuedJob()` (`extractionJobService.ts:80`) has no `actor` parameter and no `assertPermission` call.
- **Goal:** Confirm a viewer gets 404 rather than 403 for another user's document. **Check:** `getDocumentDetailForActor()` throws `NotFoundError` when `findDocumentDetail()` returns `null` (`documentService.ts:42-46`), and `NotFoundError` is status 404 (`errors.ts:36-40`).
- **Goal:** Design fix for the never-matching viewer scope. **Check:** Your proposal changes either the `document:create` row in `permissions.ts:17` or the predicate in `buildReadScope()` (`documentService.ts:29`), and you can name which test in `src/repositories/documentRepository.test.ts` would need a sibling.
