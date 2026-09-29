# Extraction job claim course

This course follows [documentRepository.ts](../src/repositories/documentRepository.ts) and [extractionJobService.ts](../src/services/extractionJobService.ts). The repository’s `markJobRunning` uses `updateMany` with both job ID and `QUEUED` status, sets RUNNING, increments attempts, and records a start time. The service checks the returned count; zero means the queued predicate no longer matches (for example, another worker claimed or deleted the job) and returns null without executing extraction.

The runtime [runtime-job-claim-contract.test.mjs](../tests/runtime-job-claim-contract.test.mjs) loads actual repository TypeScript through [load-typescript.mjs](../tests/helpers/load-typescript.mjs). A Prisma-shaped double records the where/data contract and returns count one or zero. It proves positive claim arguments, zero-count forwarding and database error propagation. No live database or worker loop runs.

This is a learning lab around conditional CRUD updates and worker ownership. It does not claim the whole extraction pipeline is tested. Read the source and evidence together: the value is the exact status predicate and count branch. The baseline code remains unchanged because this particular claim path is already guarded.
 The intended audience should compare repository arguments with the worker branch and ask which layer owns each refusal. This makes the lab useful during code review without inventing a persistence guarantee.
