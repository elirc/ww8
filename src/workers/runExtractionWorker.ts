/**
 * What this file does:
 * Provides a simple polling worker entrypoint for queued extraction jobs.
 * What calls it:
 * npm run worker and npm run worker:once execute this file.
 * What it calls:
 * extractionJobService.ts for the actual job claim-and-process flow.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Re-implementing job-processing logic inside the worker instead of reusing the service path.
 */

import { makeExtractionJobService } from "@/services/extractionJobService";

async function runOnce() {
  const extractionJobService = makeExtractionJobService();
  const result = await extractionJobService.processNextQueuedJob();

  if (!result) {
    console.log("No queued jobs were available.");
    return;
  }

  console.log(`Processed job ${result.jobId} for document ${result.documentId}.`);
}

async function main() {
  const once = process.argv.includes("--once");

  if (once) {
    await runOnce();
    return;
  }

  while (true) {
    await runOnce();
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
