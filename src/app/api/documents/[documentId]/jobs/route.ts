/**
 * What this file does:
 * Queues a new extraction job for a document.
 * What calls it:
 * The document detail page posts here when an operator queues extraction.
 * What it calls:
 * requireApiSession(), requestExtractionSchema, and extractionJobService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Trusting the client not to queue duplicate jobs instead of checking server-side for open work.
 */

import { requireApiSession } from "@/lib/auth/guards";
import { parseJsonBody, requireRouteParam } from "@/lib/http/request";
import { handleRouteError, jsonCreated } from "@/lib/http/response";
import { requestExtractionSchema } from "@/lib/validation/documentSchemas";
import { makeExtractionJobService } from "@/services/extractionJobService";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  try {
    const actor = await requireApiSession("document:request-extraction");
    const { documentId } = await context.params;
    const input = await parseJsonBody(request, requestExtractionSchema);
    const extractionJobService = makeExtractionJobService();
    const job = await extractionJobService.requestExtraction(actor, {
      documentId: requireRouteParam(documentId, "documentId"),
      extractorVersion: input.extractorVersion,
    });

    return jsonCreated(job);
  } catch (error) {
    return handleRouteError(error);
  }
}
