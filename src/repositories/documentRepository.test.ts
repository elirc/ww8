import { describe, expect, it } from "vitest";
import { buildDocumentWhereForScope } from "@/repositories/documentRepository";

describe("buildDocumentWhereForScope", () => {
  it("scopes viewer reads to the uploader id", () => {
    // This test guards against ownership leaks where one viewer could fetch another viewer's document.
    const where = buildDocumentWhereForScope({
      actorUserId: "viewer_a",
      canReadAllDocuments: false,
    });

    expect(where).toMatchObject({
      uploadedById: "viewer_a",
    });
  });

  it("does not add an uploader filter for privileged roles", () => {
    const where = buildDocumentWhereForScope({
      actorUserId: "admin_1",
      canReadAllDocuments: true,
    });

    expect(where).not.toHaveProperty("uploadedById");
  });
});
