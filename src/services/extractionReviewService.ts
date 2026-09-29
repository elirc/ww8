/**
 * What this file does:
 * Creates corrected extraction versions and enforces approval semantics.
 * What calls it:
 * The manual review API route uses makeExtractionReviewService().
 * What it calls:
 * documentRepository.ts, auditLogRepository.ts, documentStatus.ts, and RBAC helpers.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Creating a new approved version without superseding the previous approved one first.
 */

import {
  ExtractionVersionSource,
  ExtractionVersionStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { assertPermission } from "@/lib/auth/permissions";
import type { DocumentExtractionPayload, SessionUser } from "@/lib/types/domain";
import { recordAuditLog } from "@/repositories/auditLogRepository";
import {
  createExtractionVersion,
  findDocumentById,
  findLatestVersion,
  findVersionById,
  supersedeApprovedVersions,
  updateDocumentStatus,
} from "@/repositories/documentRepository";
import { assertDocumentStatusTransition } from "@/services/documentStatus";

export function makeExtractionReviewService() {
  return {
    async createCorrectedVersion(
      actor: SessionUser,
      input: {
        documentId: string;
        baseVersionId?: string;
        approve: boolean;
        extractedData: DocumentExtractionPayload;
      },
    ) {
      assertPermission(actor, "document:review");
      const document = await findDocumentById(db, input.documentId);

      if (!document) {
        throw new NotFoundError("Document not found");
      }

      const latestVersion = await findLatestVersion(db, document.id);

      if (!latestVersion) {
        throw new ConflictError("Cannot create a correction before an extraction version exists");
      }

      let parentVersionId = input.baseVersionId ?? latestVersion.id;

      if (input.baseVersionId) {
        const parentVersion = await findVersionById(db, input.baseVersionId);

        if (!parentVersion || parentVersion.documentId !== document.id) {
          throw new NotFoundError("Base version not found");
        }

        parentVersionId = parentVersion.id;
      }

      const nextStatus = input.approve ? "APPROVED" : "READY_FOR_REVIEW";
      assertDocumentStatusTransition(document.status, nextStatus);

      const version = await db.$transaction(async (transaction) => {
        if (input.approve) {
          await supersedeApprovedVersions(transaction, document.id);
        }

        const createdVersion = await createExtractionVersion(transaction, {
          documentId: document.id,
          parentVersionId,
          versionNumber: latestVersion.versionNumber + 1,
          source: ExtractionVersionSource.MANUAL_CORRECTION,
          status: input.approve
            ? ExtractionVersionStatus.APPROVED
            : ExtractionVersionStatus.DRAFT,
          schemaName: latestVersion.schemaName,
          extractedData: input.extractedData,
          createdById: actor.id,
          reviewedById: input.approve ? actor.id : undefined,
          reviewedAt: input.approve ? new Date() : undefined,
        });

        await updateDocumentStatus(transaction, document.id, nextStatus);

        return createdVersion;
      });

      await recordAuditLog(db, {
        actorId: actor.id,
        documentId: document.id,
        action: "document.version_created",
        metadata: {
          versionId: version.id,
          versionNumber: version.versionNumber,
          approve: input.approve,
        },
      });

      return version;
    },
  };
}
