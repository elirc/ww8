/**
 * What this file does:
 * Defines request validation for document upload, extraction review, and exports.
 * What calls it:
 * Document, version, and export API routes parse incoming payloads here before services run.
 * What it calls:
 * Zod and shared domain constants.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Accepting partial extraction payloads and forcing downstream code to guess which fields are safe.
 */

import { z } from "zod";
import {
  documentStatuses,
  exportDestinations,
  extractionVersionSources,
  extractionVersionStatuses,
  userRoles,
} from "@/lib/types/domain";

export const lineItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
  amount: z.number().nonnegative(),
});

export const extractionPayloadSchema = z
  .object({
    vendorName: z.string().min(1),
    invoiceNumber: z.string().min(1),
    issueDate: z.string().date(),
    dueDate: z.string().date().nullable(),
    totalAmount: z.number().nonnegative(),
    currency: z.string().min(3).max(3),
    lineItems: z.array(lineItemSchema).min(1),
    confidenceSummary: z.object({
      overall: z.number().min(0).max(1),
      fields: z
        .array(
          z.object({
            name: z.string().min(1),
            confidence: z.number().min(0).max(1),
          }),
        )
        .min(1),
    }),
    notes: z.array(z.string()),
  })
  .superRefine((value, ctx) => {
    const lineItemTotal = value.lineItems.reduce((sum, item) => sum + item.amount, 0);

    // ⚠️ SENIOR NOTE: This catches a subtle class of bugs where line items and total diverge during manual correction.
    if (Math.abs(lineItemTotal - value.totalAmount) > 0.01) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "totalAmount must equal the sum of all line item amounts",
        path: ["totalAmount"],
      });
    }
  });

export const uploadDocumentFormSchema = z.object({
  title: z.string().min(3).max(120),
  file: z
    .instanceof(File)
    .refine((file) => file.size > 0, "File is required")
    .refine(
      (file) =>
        ["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(file.type),
      "Only PDF, PNG, JPEG, and WEBP files are supported",
    ),
});

export const createDocumentResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(documentStatuses),
});

export const requestExtractionSchema = z.object({
  extractorVersion: z.string().min(1).default("demo-extractor-v1"),
});

export const manualCorrectionSchema = z.object({
  baseVersionId: z.string().optional(),
  approve: z.boolean().default(true),
  extractedData: extractionPayloadSchema,
});

export const exportDocumentSchema = z.object({
  destination: z.enum(exportDestinations),
});

export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string(),
  role: z.enum(userRoles),
});

export const documentVersionSummarySchema = z.object({
  id: z.string(),
  versionNumber: z.number().int().positive(),
  source: z.enum(extractionVersionSources),
  status: z.enum(extractionVersionStatuses),
});

export const sanityCheckEnumsSchema = z.object({
  status: z.enum(documentStatuses),
  role: z.enum(userRoles),
});
