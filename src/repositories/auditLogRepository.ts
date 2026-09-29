/**
 * What this file does:
 * Stores audit events for privileged operations and document lifecycle changes.
 * What calls it:
 * Services call recordAuditLog() after write operations.
 * What it calls:
 * Prisma through the shared db boundary.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating audit logging as optional UI telemetry instead of a server-enforced record.
 */

import type { Prisma } from "@prisma/client";
import type { DatabaseExecutor } from "@/lib/db";

export async function recordAuditLog(
  database: DatabaseExecutor,
  input: {
    actorId: string;
    documentId?: string;
    action: string;
    metadata: Prisma.InputJsonValue;
  },
) {
  return database.auditLog.create({
    data: input,
  });
}
