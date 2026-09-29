/**
 * What this file does:
 * Simulates a provider-backed extraction engine behind a swappable interface.
 * What calls it:
 * extractionJobService.ts calls runDemoDocumentExtractor() from the worker flow.
 * What it calls:
 * Only deterministic helper logic in this file.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Calling a third-party OCR provider directly from route handlers instead of hiding it behind a service boundary.
 */

import type { DocumentExtractionPayload } from "@/lib/types/domain";

type ExtractorInput = {
  documentId: string;
  title: string;
  sourceFilename: string;
  mimeType: string;
};

function deriveInvoiceNumber(filename: string) {
  const match = filename.match(/(\d{3,})/);
  return match ? `INV-${match[1]}` : `INV-${filename.replace(/\W+/g, "").slice(0, 6).toUpperCase()}`;
}

export async function runDemoDocumentExtractor(
  input: ExtractorInput,
): Promise<DocumentExtractionPayload> {
  const invoiceNumber = deriveInvoiceNumber(input.sourceFilename);
  const baseQuantity = input.mimeType.includes("pdf") ? 2 : 1;
  const lineItems = [
    {
      description: `Captured from ${input.sourceFilename}`,
      quantity: baseQuantity,
      unitPrice: 120,
      amount: 120 * baseQuantity,
    },
    {
      description: `QA review buffer for ${input.title}`,
      quantity: 1,
      unitPrice: 48.5,
      amount: 48.5,
    },
  ];

  const totalAmount = lineItems.reduce((sum, item) => sum + item.amount, 0);

  return {
    vendorName: "Northwind Paper Supply",
    invoiceNumber,
    issueDate: "2026-04-01",
    dueDate: "2026-04-30",
    totalAmount,
    currency: "USD",
    lineItems,
    confidenceSummary: {
      overall: 0.82,
      fields: [
        { name: "vendorName", confidence: 0.93 },
        { name: "invoiceNumber", confidence: 0.88 },
        { name: "issueDate", confidence: 0.9 },
        { name: "totalAmount", confidence: 0.74 },
      ],
    },
    notes: [
      `Document ${input.documentId} was processed by the demo extractor.`,
      "Replace this integration with a real OCR/LLM provider behind the same interface when ready.",
    ],
  };
}
