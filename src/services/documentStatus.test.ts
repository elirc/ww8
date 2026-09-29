import { describe, expect, it } from "vitest";
import { assertDocumentStatusTransition } from "@/services/documentStatus";

describe("assertDocumentStatusTransition", () => {
  it("rejects a direct jump from UPLOADED to EXPORTED", () => {
    // This test blocks a classic workflow bug where downstream export happens before review and approval.
    expect(() => assertDocumentStatusTransition("UPLOADED", "EXPORTED")).toThrow(
      "Invalid document status transition",
    );
  });
});
