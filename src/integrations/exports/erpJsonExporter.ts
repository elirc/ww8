/**
 * What this file does:
 * Formats an approved extraction version into a mock ERP JSON payload.
 * What calls it:
 * exportFactory.ts delegates ERP_JSON exports here.
 * What it calls:
 * No other project modules.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning only a string blob instead of a structured payload that can be audited and retried.
 */

import type { DocumentExtractionPayload } from "@/lib/types/domain";

export async function exportToErpJson(context: {
  document: { id: string; title: string; sourceFilename: string };
  version: {
    id: string;
    versionNumber: number;
    extractedData: DocumentExtractionPayload;
  };
}) {
  return {
    externalReference: `erp-${context.document.id}-${context.version.versionNumber}`,
    payload: {
      system: "ERP_JSON",
      documentId: context.document.id,
      versionId: context.version.id,
      filename: context.document.sourceFilename,
      extractedData: context.version.extractedData,
    },
  };
}
