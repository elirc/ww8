/**
 * What this file does:
 * Returns the detail view for a single document using the scoped read boundary.
 * What calls it:
 * useDocumentDetailQuery() requests this route.
 * What it calls:
 * requireApiSession(), requireRouteParam(), and documentService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Fetching by document id alone and forgetting that viewers must be ownership-scoped.
 */

import { requireApiSession } from "@/lib/auth/guards";
import { requireRouteParam } from "@/lib/http/request";
import { handleRouteError, jsonOk } from "@/lib/http/response";
import { makeDocumentService } from "@/services/documentService";

export async function GET(
  _request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  try {
    const actor = await requireApiSession("document:read");
    const { documentId } = await context.params;
    const documentService = makeDocumentService();
    const document = await documentService.getDocumentDetailForActor(
      actor,
      requireRouteParam(documentId, "documentId"),
    );

    return jsonOk(document);
  } catch (error) {
    return handleRouteError(error);
  }
}
