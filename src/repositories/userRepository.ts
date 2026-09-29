/**
 * What this file does:
 * Provides the user lookup queries needed by authentication.
 * What calls it:
 * authService.ts imports these functions.
 * What it calls:
 * Prisma through the shared db boundary.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Mixing password verification into the repository instead of keeping repositories focused on data access.
 */

import type { DatabaseExecutor } from "@/lib/db";

export async function findUserByEmail(database: DatabaseExecutor, email: string) {
  return database.user.findUnique({
    where: { email: email.toLowerCase() },
  });
}

export async function findUserById(database: DatabaseExecutor, userId: string) {
  return database.user.findUnique({
    where: { id: userId },
  });
}
