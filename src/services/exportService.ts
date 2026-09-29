/**
 * What this file does:
 * Exports the latest approved extraction version through a downstream adapter and records the run.
 * What calls it:
 * The export API route uses makeExportService().
 * What it calls:
 * documentRepository.ts, auditLogRepository.ts, documentStatus.ts, and export adapters.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Exporting the latest version regardless of approval status, which pushes draft corrections downstream.
 */

import { ExportRunStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { assertPermission } from "@/lib/auth/permissions";
import type {
  DocumentExtractionPayload,
  ExportDestination,
  SessionUser,
} from "@/lib/types/domain";
import { recordAuditLog } from "@/repositories/auditLogRepository";
import {
  createExportRun,
  findDocumentById,
  findLatestApprovedVersion,
  updateDocumentStatus,
} from "@/repositories/documentRepository";
import { exportToDestination } from "@/integrations/exports/exportFactory";
import { assertDocumentStatusTransition } from "@/services/documentStatus";

export function makeExportService() {
  return {
    async exportLatestApprovedVersion(
      actor: SessionUser,
      input: {
        documentId: string;
        destination: ExportDestination;
      },
    ) {
      assertPermission(actor, "document:export");
      const document = await findDocumentById(db, input.documentId);

      if (!document) {
        throw new NotFoundError("Document not found");
      }

      const approvedVersion = await findLatestApprovedVersion(db, document.id);

      if (!approvedVersion) {
        throw new ConflictError("Document must have an approved version before export");
      }

      assertDocumentStatusTransition(document.status, "EXPORTED");

      const adapterResult = await exportToDestination(input.destination, {
        document,
        // The service owns the boundary between untyped JSON storage and typed downstream export adapters.
        version: {
          ...approvedVersion,
          extractedData: approvedVersion.extractedData as DocumentExtractionPayload,
        },
      });

      const exportRun = await db.$transaction(async (transaction) => {
        const run = await createExportRun(transaction, {
          documentId: document.id,
          extractionVersionId: approvedVersion.id,
          destination: input.destination,
          requestedById: actor.id,
          status: ExportRunStatus.SUCCEEDED,
          exportedPayload: adapterResult.payload,
          externalReference: adapterResult.externalReference,
          completedAt: new Date(),
        });

        await updateDocumentStatus(transaction, document.id, "EXPORTED");

        return run;
      });

      await recordAuditLog(db, {
        actorId: actor.id,
        documentId: document.id,
        action: "document.exported",
        metadata: {
          exportRunId: exportRun.id,
          destination: input.destination,
        },
      });

      return exportRun;
    },
  };
}
