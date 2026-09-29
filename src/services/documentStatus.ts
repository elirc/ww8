/**
 * What this file does:
 * Defines the allowed document status transitions so lifecycle changes are reviewable in one place.
 * What calls it:
 * documentService.ts, extractionJobService.ts, extractionReviewService.ts, and exportService.ts.
 * What it calls:
 * ConflictError for invalid transitions.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Updating status with direct string assignments in several services until impossible transitions slip in unnoticed.
 */

import type { DocumentStatus } from "@/lib/types/domain";
import { ConflictError } from "@/lib/errors";

const transitions: Record<DocumentStatus, DocumentStatus[]> = {
  UPLOADED: ["PROCESSING", "FAILED"],
  PROCESSING: ["READY_FOR_REVIEW", "FAILED"],
  READY_FOR_REVIEW: ["APPROVED", "PROCESSING", "FAILED"],
  APPROVED: ["EXPORTED", "PROCESSING"],
  EXPORTED: ["PROCESSING"],
  FAILED: ["PROCESSING"],
};

export function assertDocumentStatusTransition(
  currentStatus: DocumentStatus,
  nextStatus: DocumentStatus,
) {
  if (currentStatus === nextStatus) {
    return;
  }

  if (!transitions[currentStatus].includes(nextStatus)) {
    throw new ConflictError(
      `Invalid document status transition from ${currentStatus} to ${nextStatus}`,
    );
  }
}
