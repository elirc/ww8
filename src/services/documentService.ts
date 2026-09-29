/**
 * What this file does:
 * Handles document reads and uploads, including the ownership scope used for non-privileged users.
 * What calls it:
 * Document routes and server-rendered pages call makeDocumentService().
 * What it calls:
 * documentRepository.ts, fileStorage.ts, and auditLogRepository.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Doing the viewer ownership filter only in the UI instead of applying it at the query boundary.
 */

import { DocumentStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { assertPermission } from "@/lib/auth/permissions";
import type { SessionUser } from "@/lib/types/domain";
import { saveUploadedFile } from "@/lib/storage/fileStorage";
import { recordAuditLog } from "@/repositories/auditLogRepository";
import {
  createDocument as insertDocument,
  findDocumentById,
  findDocumentDetail,
  listDocuments,
} from "@/repositories/documentRepository";

function buildReadScope(actor: SessionUser) {
  return {
    actorUserId: actor.id,
    canReadAllDocuments: actor.role !== "VIEWER",
  };
}

export function makeDocumentService() {
  return {
    async listDocumentsForActor(actor: SessionUser) {
      assertPermission(actor, "document:read");
      return listDocuments(db, buildReadScope(actor));
    },

    async getDocumentDetailForActor(actor: SessionUser, documentId: string) {
      assertPermission(actor, "document:read");
      const document = await findDocumentDetail(db, buildReadScope(actor), documentId);

      if (!document) {
        throw new NotFoundError("Document not found");
      }

      return document;
    },

    async createDocument(actor: SessionUser, input: { title: string; file: File }) {
      assertPermission(actor, "document:create");

      const storedFile = await saveUploadedFile(input.file);

      const document = await insertDocument(db, {
        title: input.title,
        sourceFilename: storedFile.sourceFilename,
        mimeType: storedFile.mimeType,
        storagePath: storedFile.relativePath,
        uploadedById: actor.id,
        status: DocumentStatus.UPLOADED,
      });

      await recordAuditLog(db, {
        actorId: actor.id,
        documentId: document.id,
        action: "document.created",
        metadata: {
          title: document.title,
          sourceFilename: document.sourceFilename,
        },
      });

      return {
        id: document.id,
        title: document.title,
        status: document.status,
      };
    },

    async getDocumentOrThrow(documentId: string) {
      const document = await findDocumentById(db, documentId);

      if (!document) {
        throw new NotFoundError("Document not found");
      }

      return document;
    },
  };
}
