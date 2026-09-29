# Solutions and review

Exercise one requires the exact ID plus QUEUED predicate and RUNNING/attempt/start payload. Exercise two yields count zero and null service work. Exercise three identifies stale-writer overwrite risk. Exercise four avoids cross-realm Date assertions. Exercise five requires a live database race test and does not treat the VM double as lock evidence.

Review [documentRepository.ts](../src/repositories/documentRepository.ts) for five points: status-qualified update, count return, attempts increment, start timestamp, and no accidental source edits. Then inspect [extractionJobService.ts](../src/services/extractionJobService.ts) for the zero-count early return. A weak test checks only that `updateMany` was called. A strong one checks the predicate and refusal semantics.

The source already contains the bounded guard, so this handoff is a learning regression rather than a production patch. It records why future refactors must preserve the conditional update. No claim is made about retries, leases, extractor errors, or transaction durability.
 The review should preserve the narrow scope of the lab. Its purpose is to make the conditional update contract hard to accidentally remove during repository refactoring.
