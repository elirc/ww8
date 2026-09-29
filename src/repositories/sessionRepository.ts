/**
 * What this file does:
 * Encapsulates session persistence so auth token logic stays server-side.
 * What calls it:
 * authService.ts uses these functions for login, session lookup, and logout.
 * What it calls:
 * Prisma through the shared db boundary.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Looking up sessions without checking revocation or expiry, which leaves stale tokens valid.
 */

import type { DatabaseExecutor } from "@/lib/db";

export async function createSession(
  database: DatabaseExecutor,
  input: {
    tokenHash: string;
    userId: string;
    expiresAt: Date;
  },
) {
  return database.session.create({
    data: input,
  });
}

export async function findActiveSessionByTokenHash(
  database: DatabaseExecutor,
  tokenHash: string,
) {
  return database.session.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
    },
    include: {
      user: true,
    },
  });
}

export async function revokeSessionByTokenHash(
  database: DatabaseExecutor,
  tokenHash: string,
) {
  return database.session.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}
