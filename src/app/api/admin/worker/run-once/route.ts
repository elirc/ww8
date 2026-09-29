/**
 * What this file does:
 * Triggers a single worker pass through the queued extraction jobs.
 * What calls it:
 * Admin and ops users can trigger this from the document detail UI.
 * What it calls:
 * requireApiSession() and extractionJobService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Putting job execution inside the request route without reusing the worker service path.
 */

import { requireApiSession } from "@/lib/auth/guards";
import { handleRouteError, jsonOk } from "@/lib/http/response";
import { makeExtractionJobService } from "@/services/extractionJobService";

export async function POST() {
  try {
    await requireApiSession("worker:run");
    const extractionJobService = makeExtractionJobService();
    const result = await extractionJobService.processNextQueuedJob();

    return jsonOk(result ?? { status: "NOOP" });
  } catch (error) {
    return handleRouteError(error);
  }
}
