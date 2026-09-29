/**
 * What this file does:
 * Defines the auth request schemas used at the HTTP boundary.
 * What calls it:
 * src/app/api/auth/login/route.ts parses requests with loginSchema.
 * What it calls:
 * Zod only.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Validating only the email while leaving password shape unchecked at the boundary.
 */

import { z } from "zod";

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
