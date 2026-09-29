# Worked claim contract

The key source in [documentRepository.ts](../src/repositories/documentRepository.ts) is:

```ts
return database.extractionJob.updateMany({
  where: { id: jobId, status: "QUEUED" },
  data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date() },
});
```

The service in [extractionJobService.ts](../src/services/extractionJobService.ts) checks `claimResult.count === 0` and returns null. This preserves a single-winner claim boundary without throwing for an ordinary competing worker. The runtime test [runtime-job-claim-contract.test.mjs](../tests/runtime-job-claim-contract.test.mjs) checks actual repository arguments for count one and count zero.

The lab’s purpose is review, not a patch: the staged baseline already contains the correct conditional predicate. A reviewer should reject a proposed `update({ where: { id }})` because it could overwrite a job after another worker changed status. The contract also requires attempts increment and a real start timestamp. It does not require a particular worker ID because this repository stores ownership through status and the surrounding job model.
 The update result is deliberately returned to the service instead of being converted into a boolean inside the repository. That preserves the count signal needed by the worker caller and keeps the data-access contract visible.
