/**
 * What this file does:
 * Persists uploaded source files under a local storage root and returns deterministic file metadata.
 * What calls it:
 * documentService.createDocument() writes files through this module.
 * What it calls:
 * node:fs/promises, node:path, and crypto.randomUUID().
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Reusing the original file name as the stored path, which causes collisions and path traversal risk.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

function getUploadRoot() {
  const configured = process.env.UPLOAD_ROOT;

  if (configured) {
    return path.resolve(/* turbopackIgnore: true */ process.cwd(), configured);
  }

  return path.join(/* turbopackIgnore: true */ process.cwd(), "storage", "uploads");
}

export async function saveUploadedFile(file: File) {
  const uploadRoot = getUploadRoot();
  const extension = path.extname(file.name) || ".bin";
  const storageName = `${crypto.randomUUID()}${extension}`;
  const absolutePath = path.join(uploadRoot, storageName);
  const bytes = Buffer.from(await file.arrayBuffer());

  await mkdir(uploadRoot, { recursive: true });

  // ⚠️ SENIOR NOTE: The server-generated file name prevents one user's upload from overwriting another user's document.
  await writeFile(absolutePath, bytes);

  return {
    absolutePath,
    relativePath: path.relative(process.cwd(), absolutePath).replaceAll("\\", "/"),
    sourceFilename: file.name,
    mimeType: file.type || "application/octet-stream",
  };
}
