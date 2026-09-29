# Testing and debugging

Run `node --experimental-vm-modules --test tests/runtime-job-claim-contract.test.mjs`. [load-typescript.mjs](../tests/helpers/load-typescript.mjs) loads actual repository code. The Prisma-shaped double records `updateMany` arguments and returns one or zero. Evidence is [4d914b7440f4-runtime-job-claim-contract.tap.txt](evidence/crud-b07-astra-runtime.log).

For a positive claim, inspect ID, status, RUNNING payload, increment one, and the Date-like start value. For refusal, return count zero and verify the where predicate remains identical. A common mistake is to test only returned count and miss that the update omitted the QUEUED condition.

This lab does not run `processNextQueuedJob`, so it does not prove extractor suppression, transaction behavior, or audit output. A service-level test should supply count zero and assert `runDemoDocumentExtractor` is not called. A database integration test should run two workers against one queued row and observe one successful count. Avoid claiming that a mock executes row locks.
 Record the test command and TAP output in the handoff so a future maintainer can distinguish a source contract check from a full worker integration run.
