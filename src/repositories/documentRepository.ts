/**
 * What this file does:
 * Owns all document, extraction job, version, and export queries.
 * What calls it:
 * documentService.ts, extractionJobService.ts, extractionReviewService.ts, and exportService.ts.
 * What it calls:
 * Prisma through the shared db boundary and local mapping helpers.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Forgetting to apply the viewer ownership scope on every read query, which leaks documents across users.
 */

import type { Prisma } from "@prisma/client";
import {
  DocumentStatus,
  ExportRunStatus,
  ExtractionJobStatus,
  ExtractionVersionSource,
  ExtractionVersionStatus,
} from "@prisma/client";
import type { DatabaseExecutor } from "@/lib/db";
import type {
  DocumentDetail,
  DocumentExtractionPayload,
  DocumentListItem,
  ExportDestination,
} from "@/lib/types/domain";

type DocumentReadScope = {
  actorUserId: string;
  canReadAllDocuments: boolean;
};

export function buildDocumentWhereForScope(
  scope: DocumentReadScope,
  documentId?: string,
): Prisma.DocumentWhereInput {
  return {
    ...(documentId ? { id: documentId } : {}),
    ...(scope.canReadAllDocuments
      ? {}
      : {
          // This is the ownership boundary for non-privileged users in the single-tenant v1 design.
          uploadedById: scope.actorUserId,
        }),
  };
}

function mapUser(user: {
  id: string;
  name: string;
  email: string;
  role: string;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as DocumentListItem["uploadedBy"]["role"],
  };
}

function mapDocumentListItem(document: {
  id: string;
  title: string;
  sourceFilename: string;
  mimeType: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  uploadedBy: { id: string; name: string; email: string; role: string };
  extractionJobs: { status: string }[];
  extractionVersions: { versionNumber: number; status: string }[];
}) {
  const latestVersion = document.extractionVersions[0];
  const latestApprovedVersion = document.extractionVersions.find(
    (version) => version.status === "APPROVED",
  );

  return {
    id: document.id,
    title: document.title,
    sourceFilename: document.sourceFilename,
    mimeType: document.mimeType,
    status: document.status as DocumentListItem["status"],
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    uploadedBy: mapUser(document.uploadedBy),
    latestVersionNumber: latestVersion?.versionNumber ?? null,
    latestApprovedVersionNumber: latestApprovedVersion?.versionNumber ?? null,
    latestJobStatus: (document.extractionJobs[0]?.status as DocumentListItem["latestJobStatus"]) ?? null,
  } satisfies DocumentListItem;
}

export async function listDocuments(
  database: DatabaseExecutor,
  scope: DocumentReadScope,
) {
  const documents = await database.document.findMany({
    where: buildDocumentWhereForScope(scope),
    orderBy: {
      createdAt: "desc",
    },
    include: {
      uploadedBy: true,
      extractionJobs: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      extractionVersions: {
        orderBy: { versionNumber: "desc" },
        select: {
          versionNumber: true,
          status: true,
        },
      },
    },
  });

  return documents.map(mapDocumentListItem);
}

export async function findDocumentDetail(
  database: DatabaseExecutor,
  scope: DocumentReadScope,
  documentId: string,
) {
  const document = await database.document.findFirst({
    where: buildDocumentWhereForScope(scope, documentId),
    include: {
      uploadedBy: true,
      extractionJobs: {
        orderBy: { createdAt: "desc" },
        include: {
          requestedBy: true,
        },
      },
      extractionVersions: {
        orderBy: { versionNumber: "desc" },
        include: {
          createdBy: true,
          reviewedBy: true,
        },
      },
      exportRuns: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!document) {
    return null;
  }

  const base = mapDocumentListItem(document);

  return {
    ...base,
    storagePath: document.storagePath,
    jobs: document.extractionJobs.map((job: (typeof document.extractionJobs)[number]) => ({
      id: job.id,
      status: job.status,
      extractorVersion: job.extractorVersion,
      attempts: job.attempts,
      requestedBy: {
        id: job.requestedBy.id,
        name: job.requestedBy.name,
        role: job.requestedBy.role,
      },
      createdAt: job.createdAt.toISOString(),
      startedAt: job.startedAt?.toISOString() ?? null,
      completedAt: job.completedAt?.toISOString() ?? null,
      errorMessage: job.errorMessage,
    })),
    versions: document.extractionVersions.map(
      (version: (typeof document.extractionVersions)[number]) => ({
      id: version.id,
      versionNumber: version.versionNumber,
      source: version.source,
      status: version.status,
      schemaName: version.schemaName,
      extractedData: version.extractedData as DocumentExtractionPayload,
      createdBy: {
        id: version.createdBy.id,
        name: version.createdBy.name,
        role: version.createdBy.role,
      },
      reviewedBy: version.reviewedBy
        ? {
            id: version.reviewedBy.id,
            name: version.reviewedBy.name,
            role: version.reviewedBy.role,
          }
        : null,
      createdAt: version.createdAt.toISOString(),
      reviewedAt: version.reviewedAt?.toISOString() ?? null,
      parentVersionId: version.parentVersionId,
      }),
    ),
    exports: document.exportRuns.map((run: (typeof document.exportRuns)[number]) => ({
      id: run.id,
      destination: run.destination,
      status: run.status,
      externalReference: run.externalReference,
      createdAt: run.createdAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
    })),
  } satisfies DocumentDetail;
}

export async function createDocument(
  database: DatabaseExecutor,
  input: {
    title: string;
    sourceFilename: string;
    mimeType: string;
    storagePath: string;
    uploadedById: string;
    status: DocumentStatus;
  },
) {
  return database.document.create({
    data: input,
  });
}

export async function findDocumentById(database: DatabaseExecutor, documentId: string) {
  return database.document.findUnique({
    where: { id: documentId },
  });
}

export async function updateDocumentStatus(
  database: DatabaseExecutor,
  documentId: string,
  status: DocumentStatus,
) {
  return database.document.update({
    where: { id: documentId },
    data: { status },
  });
}

export async function hasOpenExtractionJob(database: DatabaseExecutor, documentId: string) {
  const openJob = await database.extractionJob.findFirst({
    where: {
      documentId,
      status: {
        in: ["QUEUED", "RUNNING"],
      },
    },
  });

  return Boolean(openJob);
}

export async function createExtractionJob(
  database: DatabaseExecutor,
  input: {
    documentId: string;
    requestedById: string;
    extractorVersion: string;
    status: ExtractionJobStatus;
  },
) {
  return database.extractionJob.create({
    data: input,
  });
}

export async function findQueuedJob(database: DatabaseExecutor) {
  return database.extractionJob.findFirst({
    where: { status: "QUEUED" },
    orderBy: { createdAt: "asc" },
    include: {
      document: true,
      requestedBy: true,
    },
  });
}

export async function markJobRunning(database: DatabaseExecutor, jobId: string) {
  return database.extractionJob.updateMany({
    where: {
      id: jobId,
      status: "QUEUED",
    },
    data: {
      status: "RUNNING",
      attempts: {
        increment: 1,
      },
      startedAt: new Date(),
    },
  });
}

export async function markJobFailed(
  database: DatabaseExecutor,
  jobId: string,
  errorMessage: string,
) {
  return database.extractionJob.update({
    where: { id: jobId },
    data: {
      status: "FAILED",
      completedAt: new Date(),
      errorMessage,
    },
  });
}

export async function markJobSucceeded(database: DatabaseExecutor, jobId: string) {
  return database.extractionJob.update({
    where: { id: jobId },
    data: {
      status: "SUCCEEDED",
      completedAt: new Date(),
      errorMessage: null,
    },
  });
}

export async function findLatestVersion(database: DatabaseExecutor, documentId: string) {
  return database.extractionVersion.findFirst({
    where: { documentId },
    orderBy: { versionNumber: "desc" },
  });
}

export async function findLatestApprovedVersion(
  database: DatabaseExecutor,
  documentId: string,
) {
  return database.extractionVersion.findFirst({
    where: {
      documentId,
      status: "APPROVED",
    },
    orderBy: { versionNumber: "desc" },
  });
}

export async function findVersionById(database: DatabaseExecutor, versionId: string) {
  return database.extractionVersion.findUnique({
    where: { id: versionId },
  });
}

export async function supersedeApprovedVersions(
  database: DatabaseExecutor,
  documentId: string,
) {
  return database.extractionVersion.updateMany({
    where: {
      documentId,
      status: "APPROVED",
    },
    data: {
      status: "SUPERSEDED",
    },
  });
}

export async function createExtractionVersion(
  database: DatabaseExecutor,
  input: {
    documentId: string;
    extractionJobId?: string;
    parentVersionId?: string;
    versionNumber: number;
    source: ExtractionVersionSource;
    status: ExtractionVersionStatus;
    schemaName: string;
    extractedData: Prisma.InputJsonValue;
    createdById: string;
    reviewedById?: string;
    reviewedAt?: Date;
  },
) {
  return database.extractionVersion.create({
    data: input,
  });
}

export async function createExportRun(
  database: DatabaseExecutor,
  input: {
    documentId: string;
    extractionVersionId: string;
    destination: ExportDestination;
    requestedById: string;
    status: ExportRunStatus;
    exportedPayload: Prisma.InputJsonValue;
    externalReference?: string;
    completedAt?: Date;
    errorMessage?: string;
  },
) {
  return database.exportRun.create({
    data: input,
  });
}
