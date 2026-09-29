import { describe, expect, it } from "vitest";
import { manualCorrectionSchema } from "@/lib/validation/documentSchemas";

describe("manualCorrectionSchema", () => {
  it("rejects a correction payload whose total does not equal the line-item sum", () => {
    // This test catches a subtle data integrity bug that would otherwise export inconsistent financial records.
    const result = manualCorrectionSchema.safeParse({
      approve: true,
      extractedData: {
        vendorName: "Northwind",
        invoiceNumber: "INV-1001",
        issueDate: "2026-04-01",
        dueDate: "2026-04-30",
        totalAmount: 999,
        currency: "USD",
        lineItems: [
          {
            description: "Paper",
            quantity: 1,
            unitPrice: 100,
            amount: 100,
          },
        ],
        confidenceSummary: {
          overall: 0.8,
          fields: [{ name: "totalAmount", confidence: 0.8 }],
        },
        notes: [],
      },
    });

    expect(result.success).toBe(false);
  });
});
