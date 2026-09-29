# Practice

Exercise one: a job is QUEUED. Predict the update where and data. Answer: ID plus QUEUED predicate; status RUNNING, attempts increment one, startedAt now.

Exercise two: a second worker calls claim after the first succeeds. Predict count and service behavior. Answer: count zero; service returns null and does not execute extraction.

Exercise three: remove status from the predicate. What race becomes possible? A stale worker could update a job already RUNNING or completed. Explain why an ID-only update is weaker.

Exercise four: assert that startedAt is a Date-like value without relying on VM realm identity. Use `typeof value.getTime === "function"`. Cross-realm `instanceof Date` can fail in loader tests.

Exercise five: design a real integration test with two workers and one queued row. Required result: one update count one and one count zero. Name what remains unknown in the pure harness: database locking and process scheduling.
 Grade explanations for both the expected branch and the missing evidence: a correct answer names the status predicate and also states that only a real database can demonstrate lock behavior.
