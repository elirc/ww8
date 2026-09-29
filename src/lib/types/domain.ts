/**
 * What this file does:
 * Defines the core domain types shared by validation, services, repositories, and UI.
 * What calls it:
 * Service modules, route handlers, hooks, and test factories import these shared shapes.
 * What it calls:
 * It only exports plain TypeScript types and constants.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting database-only types leak everywhere, which makes tests and non-database integrations harder to evolve.
 */

export const userRoles = ["ADMIN", "OPS", "REVIEWER", "VIEWER"] as const;
export type UserRole = (typeof userRoles)[number];

export const documentStatuses = [
  "UPLOADED",
  "PROCESSING",
  "READY_FOR_REVIEW",
  "APPROVED",
  "EXPORTED",
  "FAILED",
] as const;
export type DocumentStatus = (typeof documentStatuses)[number];

export const extractionJobStatuses = [
  "QUEUED",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
] as const;
export type ExtractionJobStatus = (typeof extractionJobStatuses)[number];

export const extractionVersionSources = [
  "AUTOMATED",
  "MANUAL_CORRECTION",
] as const;
export type ExtractionVersionSource = (typeof extractionVersionSources)[number];

export const extractionVersionStatuses = [
  "DRAFT",
  "APPROVED",
  "SUPERSEDED",
] as const;
export type ExtractionVersionStatus = (typeof extractionVersionStatuses)[number];

export const exportDestinations = ["ERP_JSON", "DATA_WAREHOUSE_CSV"] as const;
export type ExportDestination = (typeof exportDestinations)[number];

export type ExtractionLineItem = {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
};

export type ExtractionFieldConfidence = {
  name: string;
  confidence: number;
};

export type DocumentExtractionPayload = {
  vendorName: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string | null;
  totalAmount: number;
  currency: string;
  lineItems: ExtractionLineItem[];
  confidenceSummary: {
    overall: number;
    fields: ExtractionFieldConfidence[];
  };
  notes: string[];
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
};

export type DocumentListItem = {
  id: string;
  title: string;
  sourceFilename: string;
  mimeType: string;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
  uploadedBy: Pick<SessionUser, "id" | "name" | "email" | "role">;
  latestVersionNumber: number | null;
  latestApprovedVersionNumber: number | null;
  latestJobStatus: ExtractionJobStatus | null;
};

export type ExtractionJobSummary = {
  id: string;
  status: ExtractionJobStatus;
  extractorVersion: string;
  attempts: number;
  requestedBy: Pick<SessionUser, "id" | "name" | "role">;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  errorMessage: string | null;
};

export type ExtractionVersionSummary = {
  id: string;
  versionNumber: number;
  source: ExtractionVersionSource;
  status: ExtractionVersionStatus;
  schemaName: string;
  extractedData: DocumentExtractionPayload;
  createdBy: Pick<SessionUser, "id" | "name" | "role">;
  reviewedBy: Pick<SessionUser, "id" | "name" | "role"> | null;
  createdAt: string;
  reviewedAt: string | null;
  parentVersionId: string | null;
};

export type ExportRunSummary = {
  id: string;
  destination: ExportDestination;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
  externalReference: string | null;
  createdAt: string;
  completedAt: string | null;
};

export type DocumentDetail = DocumentListItem & {
  storagePath: string;
  jobs: ExtractionJobSummary[];
  versions: ExtractionVersionSummary[];
  exports: ExportRunSummary[];
};

export type AuditMetadata = Record<string, unknown>;
