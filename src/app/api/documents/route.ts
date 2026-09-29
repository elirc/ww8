/**
 * What this file does:
 * Lists documents for the current user and accepts new uploads.
 * What calls it:
 * useDocumentsQuery() GETs here and UploadDocumentForm POSTs here.
 * What it calls:
 * requireApiSession(), document schemas, documentService.ts, and response helpers.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting the upload route bypass the same permission checks as the list route.
 */

import { requireApiSession } from "@/lib/auth/guards";
import { parseFormData } from "@/lib/http/request";
import { handleRouteError, jsonCreated, jsonOk } from "@/lib/http/response";
import { uploadDocumentFormSchema } from "@/lib/validation/documentSchemas";
import { makeDocumentService } from "@/services/documentService";

export async function GET() {
  try {
    const actor = await requireApiSession("document:read");
    const documentService = makeDocumentService();
    const documents = await documentService.listDocumentsForActor(actor);

    return jsonOk(documents);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiSession("document:create");
    const input = await parseFormData(request, uploadDocumentFormSchema);
    const documentService = makeDocumentService();
    const document = await documentService.createDocument(actor, input);

    return jsonCreated(document);
  } catch (error) {
    return handleRouteError(error);
  }
}
