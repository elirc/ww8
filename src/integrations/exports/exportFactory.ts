/**
 * What this file does:
 * Selects the downstream export adapter for a document export run.
 * What calls it:
 * exportService.ts calls exportToDestination() before recording an export run.
 * What it calls:
 * The ERP JSON and warehouse CSV adapter modules.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Embedding switch-based export formatting inside the service instead of behind adapter modules.
 */

import type {
  DocumentExtractionPayload,
  ExportDestination,
} from "@/lib/types/domain";
import { exportToErpJson } from "@/integrations/exports/erpJsonExporter";
import { exportToWarehouseCsv } from "@/integrations/exports/warehouseCsvExporter";

type ExportContext = {
  document: {
    id: string;
    title: string;
    sourceFilename: string;
  };
  version: {
    id: string;
    versionNumber: number;
    extractedData: DocumentExtractionPayload;
  };
};

export async function exportToDestination(
  destination: ExportDestination,
  context: ExportContext,
) {
  switch (destination) {
    case "ERP_JSON":
      return exportToErpJson(context);
    case "DATA_WAREHOUSE_CSV":
      return exportToWarehouseCsv(context);
    default:
      return exportToErpJson(context);
  }
}
