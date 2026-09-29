# Testing Rationale

## `src/app/api/documents/[documentId]/jobs/route.test.ts` - `returns 403 when a viewer tries to queue extraction`
This is worth a test because extraction is a privileged, potentially expensive operation. If a `VIEWER` could hit this endpoint successfully, the app would be violating both RBAC and operational expectations. In a production system, I would expand this with integration coverage that verifies the route, guard, and service all reject the action consistently and that no `ExtractionJob` row is created.

## `src/lib/validation/documentSchemas.test.ts` - `rejects a correction payload whose total does not equal the line-item sum`
This is worth a test because manual correction is the last human checkpoint before approved data can be exported. If the validation boundary lets inconsistent financial totals through, downstream systems receive contradictory data that becomes difficult to reconcile later. A fuller production suite would add more negative cases around malformed dates, unsupported currencies, empty line items, and confidence metadata.

## `src/services/documentStatus.test.ts` - `rejects a direct jump from UPLOADED to EXPORTED`
This is worth a test because lifecycle bugs are usually subtle and very expensive. If the state machine allows export before review, the whole operational workflow collapses. A fuller production suite would exercise every allowed and forbidden transition, ideally table-driven, and verify that service callers use the transition helper consistently.

## `src/repositories/documentRepository.test.ts` - `scopes viewer reads to the uploader id`
This is worth a test because ownership leaks are security incidents, not just query bugs. The explicit scope helper in `src/repositories/documentRepository.ts` is the app's current isolation boundary for non-privileged users. A fuller production suite would add database-backed tests proving that a viewer cannot list or fetch another viewer's records through the real API, not just through the query helper.

