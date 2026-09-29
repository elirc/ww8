/**
 * What this file does:
 * Creates the shared Prisma client and gives services a single transaction-aware database boundary.
 * What calls it:
 * Repository and service modules import db or DatabaseExecutor from here.
 * What it calls:
 * PrismaClient from @prisma/client.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Creating a new PrismaClient per request, which quietly causes connection churn and flaky local development.
 */

import { Prisma, PrismaClient } from "@prisma/client";

declare global {
  var __documentPipelinePrisma: PrismaClient | undefined;
}

function getDatabaseUrl() {
  return (
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@localhost:5432/document_pipeline?schema=public"
  );
}

export const db =
  globalThis.__documentPipelinePrisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: getDatabaseUrl(),
      },
    },
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__documentPipelinePrisma = db;
}

export type DatabaseExecutor = PrismaClient | Prisma.TransactionClient;
