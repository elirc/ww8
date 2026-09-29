# Verification

The source reviewed is [documentRepository.ts](../src/repositories/documentRepository.ts), especially `markJobRunning`, with orchestration in [extractionJobService.ts](../src/services/extractionJobService.ts). Runtime coverage is [runtime-job-claim-contract.test.mjs](../tests/runtime-job-claim-contract.test.mjs), loaded through [load-typescript.mjs](../tests/helpers/load-typescript.mjs), and captured at [4d914b7440f4-runtime-job-claim-contract.tap.txt](evidence/crud-b07-astra-runtime.log).

Executed command:

```text
node --experimental-vm-modules --test tests/runtime-job-claim-contract.test.mjs
```

Result: 3 tests passed, 0 failed. The positive case checks the actual repository’s ID/status predicate, RUNNING update, attempt increment, and start timestamp. The refusal case checks a zero count for a competing worker.

No production source change is proposed because the staged implementation already has the guarded update. The lab does not execute a worker, extractor, Prisma, SQL locks, transactions, audit, or concurrent processes. It supports a narrow CRUD claim contract only. A follow-up integration test should verify service zero-count behavior and two-worker database behavior.
 The evidence is intentionally small but substantive: three cases execute the production repository function and inspect its write contract, while broader worker behavior remains a named follow-up.
 Reviewers can extend the lab with service-level extractor refusal and a live two-worker database test when those dependencies are available.

The third case injects a database error and checks exact error identity with one attempted call. All fixtures are independent. Count0 is returned by the adapter, not produced by an actual race; only a database-backed test could demonstrate that runtime outcome under competing workers.

## Astra execution evidence

The captured focused production-source suite executed 3 tests: all passed, zero failed and zero skipped. Read the [captured output](evidence/crud-b07-astra-runtime.log) and [exact command and limits](evidence/results.json). Earlier check records remain preserved in the workspace.
