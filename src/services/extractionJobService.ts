/**
 * What this file does:
 * Queues extraction jobs and processes them through the extractor integration and versioning flow.
 * What calls it:
 * Job routes and the background worker call makeExtractionJobService().
 * What it calls:
 * documentRepository.ts, auditLogRepository.ts, documentStatus.ts, and demoDocumentExtractor.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Marking jobs RUNNING before safely claiming them, which causes duplicate work under concurrency.
 */

import {
  ExtractionJobStatus,
  ExtractionVersionSource,
  ExtractionVersionStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { assertPermission } from "@/lib/auth/permissions";
import type { SessionUser } from "@/lib/types/domain";
import { recordAuditLog } from "@/repositories/auditLogRepository";
import {
  createExtractionJob,
  createExtractionVersion,
  findDocumentById,
  findLatestVersion,
  findQueuedJob,
  hasOpenExtractionJob,
  markJobFailed,
  markJobRunning,
  markJobSucceeded,
  updateDocumentStatus,
} from "@/repositories/documentRepository";
import { runDemoDocumentExtractor } from "@/integrations/extraction/demoDocumentExtractor";
import { assertDocumentStatusTransition } from "@/services/documentStatus";

export function makeExtractionJobService() {
  return {
    async requestExtraction(
      actor: SessionUser,
      input: { documentId: string; extractorVersion: string },
    ) {
      assertPermission(actor, "document:request-extraction");
      const document = await findDocumentById(db, input.documentId);

      if (!document) {
        throw new NotFoundError("Document not found");
      }

      if (await hasOpenExtractionJob(db, document.id)) {
        throw new ConflictError("Document already has an open extraction job");
      }

      assertDocumentStatusTransition(document.status, "PROCESSING");

      const job = await db.$transaction(async (transaction) => {
        await updateDocumentStatus(transaction, document.id, "PROCESSING");

        return createExtractionJob(transaction, {
          documentId: document.id,
          requestedById: actor.id,
          extractorVersion: input.extractorVersion,
          status: ExtractionJobStatus.QUEUED,
        });
      });

      await recordAuditLog(db, {
        actorId: actor.id,
        documentId: document.id,
        action: "document.extraction_requested",
        metadata: {
          jobId: job.id,
          extractorVersion: input.extractorVersion,
        },
      });

      return job;
    },

    async processNextQueuedJob() {
      const queuedJob = await findQueuedJob(db);

      if (!queuedJob) {
        return null;
      }

      const claimResult = await markJobRunning(db, queuedJob.id);

      // ⚠️ SENIOR NOTE: Another worker may have claimed the same queued job first, so never assume the first read is still valid.
      if (claimResult.count === 0) {
        return null;
      }

      try {
        const latestVersion = await findLatestVersion(db, queuedJob.documentId);
        const extractedData = await runDemoDocumentExtractor({
          documentId: queuedJob.document.id,
          title: queuedJob.document.title,
          sourceFilename: queuedJob.document.sourceFilename,
          mimeType: queuedJob.document.mimeType,
        });

        await db.$transaction(async (transaction) => {
          await createExtractionVersion(transaction, {
            documentId: queuedJob.documentId,
            extractionJobId: queuedJob.id,
            versionNumber: (latestVersion?.versionNumber ?? 0) + 1,
            source: ExtractionVersionSource.AUTOMATED,
            status: ExtractionVersionStatus.DRAFT,
            schemaName: "invoice.v1",
            extractedData,
            createdById: queuedJob.requestedById,
          });

          await markJobSucceeded(transaction, queuedJob.id);
          await updateDocumentStatus(transaction, queuedJob.documentId, "READY_FOR_REVIEW");
        });

        await recordAuditLog(db, {
          actorId: queuedJob.requestedById,
          documentId: queuedJob.documentId,
          action: "document.extraction_completed",
          metadata: {
            jobId: queuedJob.id,
            extractorVersion: queuedJob.extractorVersion,
          },
        });

        return {
          jobId: queuedJob.id,
          documentId: queuedJob.documentId,
          status: "SUCCEEDED" as const,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Document extraction failed unexpectedly";

        await db.$transaction(async (transaction) => {
          await markJobFailed(transaction, queuedJob.id, message);
          await updateDocumentStatus(transaction, queuedJob.documentId, "FAILED");
        });

        await recordAuditLog(db, {
          actorId: queuedJob.requestedById,
          documentId: queuedJob.documentId,
          action: "document.extraction_failed",
          metadata: {
            jobId: queuedJob.id,
            errorMessage: message,
          },
        });

        throw error;
      }
    },
  };
}
