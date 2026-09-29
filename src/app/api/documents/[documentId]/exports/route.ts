/**
 * What this file does:
 * Exports the latest approved document version to a downstream adapter.
 * What calls it:
 * The document detail page posts here when an operator exports data.
 * What it calls:
 * requireApiSession(), exportDocumentSchema, and exportService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting exports run from any version instead of forcing an approved version boundary.
 */

import { requireApiSession } from "@/lib/auth/guards";
import { parseJsonBody, requireRouteParam } from "@/lib/http/request";
import { handleRouteError, jsonCreated } from "@/lib/http/response";
import { exportDocumentSchema } from "@/lib/validation/documentSchemas";
import { makeExportService } from "@/services/exportService";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  try {
    const actor = await requireApiSession("document:export");
    const { documentId } = await context.params;
    const input = await parseJsonBody(request, exportDocumentSchema);
    const exportService = makeExportService();
    const result = await exportService.exportLatestApprovedVersion(actor, {
      documentId: requireRouteParam(documentId, "documentId"),
      destination: input.destination,
    });

    return jsonCreated(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
