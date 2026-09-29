# Trace lab

Trace repository success: `markJobRunning(db, job-1)` calls `updateMany`; the where object names job-1 and QUEUED; data sets RUNNING, increments attempts, and assigns Date. The database result count one returns to the caller.

Trace refusal: the same function receives job-2 and the double returns zero. The repository does not throw or reinterpret the result. The service above it is responsible for returning null and skipping extraction when it sees zero.

| checkpoint | count one | count zero |
|---|---|---|
| ID predicate | present | present |
| QUEUED predicate | present | present |
| update result | 1 | 0 |
| worker action | process | stop |

The pure lab stops at the repository boundary. To extend the trace, instrument the service’s claim branch and extractor call. A correct service test would show count zero ends before `findLatestVersion` and `runDemoDocumentExtractor`. A database trace would additionally show whether concurrent transactions serialize row ownership. Do not infer either from this three-case contract test.
