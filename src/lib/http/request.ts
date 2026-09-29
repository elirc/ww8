/**
 * What this file does:
 * Provides explicit JSON and route-param parsing helpers so route files stay thin.
 * What calls it:
 * API route handlers under src/app/api.
 * What it calls:
 * Zod schemas and the ValidationBoundaryError class.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Casting request bodies directly to TypeScript types without runtime validation.
 */

import { z } from "zod";
import { ValidationBoundaryError } from "@/lib/errors";

export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema,
) {
  const raw = await request.json();
  return schema.parse(raw);
}

export async function parseFormData<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema,
) {
  const formData = await request.formData();
  return schema.parse(Object.fromEntries(formData.entries()));
}

export function requireRouteParam(value: string | undefined, label: string) {
  if (!value) {
    throw new ValidationBoundaryError(`Missing required route param: ${label}`);
  }

  return value;
}
