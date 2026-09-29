# Concepts: conditional claim

A worker claim is a compare-and-set operation expressed through a database update. The worker may have read a queued job, but the authoritative write must still require `status = QUEUED`. If another worker wins first, the second update matches zero rows. Treating zero as success would allow duplicate extraction work.

The repository increments attempts in the same update that changes status. That makes the attempt count part of the claim write. `startedAt` records when the successful claimant began. The service’s branch turns count zero into a benign no-work result rather than an exception because another worker may be progressing normally.

| precondition | update count | interpretation |
|---|---:|---|
| ID exists and queued | 1 | this worker owns claim |
| ID missing | 0 | nothing to process |
| ID already running | 0 | another claimant owns it |

The runtime lab proves this contract with a Prisma-shaped double. It cannot prove row locks, transaction isolation, or behavior across processes. The repository’s `findQueuedJob` and `markJobRunning` are separate calls, so the update predicate is the important race boundary. A future lease timeout or retry policy would need its own source and tests.
