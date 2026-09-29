# Codebase map

A queued extraction request is created by [extractionJobService.ts](../src/services/extractionJobService.ts), which also processes jobs. It finds an oldest queued job, calls repository `markJobRunning`, and stops when the result count is zero. On count one, it loads the latest version, invokes the extractor, and uses transactions to create a draft version, mark success, and move the document to READY_FOR_REVIEW.

The claim primitive lives in [documentRepository.ts](../src/repositories/documentRepository.ts). Its `updateMany` predicate is `{ id: jobId, status: "QUEUED" }`; its data sets RUNNING, increments attempts, and sets startedAt. The test [runtime-job-claim-contract.test.mjs](../tests/runtime-job-claim-contract.test.mjs) loads this actual function and stubs only Prisma enums.

| call | expected |
|---|---|
| queued job claim | count one, RUNNING payload |
| already claimed job | count zero |
| service count zero | return null, skip extractor |
| service count one | continue processing |

The lab asserts repository arguments, not SQL execution. It does not cover extractor failure, document status transitions, or transaction rollback.
