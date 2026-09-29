import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/errors";

const requireApiSessionMock = vi.fn();

vi.mock("@/lib/auth/guards", () => ({
  requireApiSession: requireApiSessionMock,
}));

vi.mock("@/services/extractionJobService", () => ({
  makeExtractionJobService: () => ({
    requestExtraction: vi.fn(),
  }),
}));

describe("POST /api/documents/[documentId]/jobs", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns 403 when a viewer tries to queue extraction", async () => {
    // This test protects a real production risk: letting read-only users trigger expensive background work.
    requireApiSessionMock.mockRejectedValueOnce(
      new AuthorizationError("VIEWER cannot perform permission document:request-extraction"),
    );

    const { POST } = await import("@/app/api/documents/[documentId]/jobs/route");

    const response = await POST(
      new Request("http://localhost/api/documents/doc_1/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ extractorVersion: "demo-extractor-v1" }),
      }),
      {
        params: Promise.resolve({ documentId: "doc_1" }),
      },
    );

    expect(response.status).toBe(403);
  });
});
