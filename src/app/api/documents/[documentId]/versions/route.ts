/**
 * What this file does:
 * Creates a corrected extraction version and optionally approves it.
 * What calls it:
 * ReviewVersionForm posts reviewer corrections here.
 * What it calls:
 * requireApiSession(), manualCorrectionSchema, and extractionReviewService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Accepting partial or invalid corrected payloads and trying to fix them deeper in the service layer.
 */

import { requireApiSession } from "@/lib/auth/guards";
import { parseJsonBody, requireRouteParam } from "@/lib/http/request";
import { handleRouteError, jsonCreated } from "@/lib/http/response";
import { manualCorrectionSchema } from "@/lib/validation/documentSchemas";
import { makeExtractionReviewService } from "@/services/extractionReviewService";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  try {
    const actor = await requireApiSession("document:review");
    const { documentId } = await context.params;
    const input = await parseJsonBody(request, manualCorrectionSchema);
    const extractionReviewService = makeExtractionReviewService();
    const version = await extractionReviewService.createCorrectedVersion(actor, {
      documentId: requireRouteParam(documentId, "documentId"),
      baseVersionId: input.baseVersionId,
      approve: input.approve,
      extractedData: input.extractedData,
    });

    return jsonCreated(version);
  } catch (error) {
    return handleRouteError(error);
  }
}
