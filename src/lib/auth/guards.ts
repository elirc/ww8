/**
 * What this file does:
 * Centralizes authenticated page and API access so route files stay small and consistent.
 * What calls it:
 * Route handlers and dashboard layouts call requireApiSession() or requirePageSession().
 * What it calls:
 * Auth service, session cookie helpers, and the RBAC permission map.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Performing auth checks in the client only, which leaves server endpoints exposed.
 */

import { redirect } from "next/navigation";
import { AuthenticationError } from "@/lib/errors";
import { assertPermission, type Permission } from "@/lib/auth/permissions";
import { readSessionToken } from "@/lib/auth/session";
import { makeAuthService } from "@/services/authService";

export async function requireApiSession(permission?: Permission) {
  const token = await readSessionToken();
  const authService = makeAuthService();
  const session = await authService.getSessionFromToken(token);

  if (!session) {
    throw new AuthenticationError();
  }

  if (permission) {
    assertPermission(session, permission);
  }

  return session;
}

export async function requirePageSession(permission?: Permission) {
  const token = await readSessionToken();
  const authService = makeAuthService();
  const session = await authService.getSessionFromToken(token);

  if (!session) {
    redirect("/login");
  }

  if (permission) {
    assertPermission(session, permission);
  }

  return session;
}
