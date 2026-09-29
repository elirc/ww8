/**
 * What this file does:
 * Reads and writes the signed-in session token cookie used by both pages and APIs.
 * What calls it:
 * Auth service, requireApiSession(), and dashboard layouts call these helpers.
 * What it calls:
 * next/headers cookies() and runtime env defaults.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Storing user role data only in the cookie instead of checking the server-side session record.
 */

import { cookies } from "next/headers";

const DEFAULT_COOKIE_NAME = "document_pipeline_session";
const DEFAULT_TTL_HOURS = 12;

export function getSessionCookieName() {
  return process.env.SESSION_COOKIE_NAME ?? DEFAULT_COOKIE_NAME;
}

export function getSessionTtlHours() {
  return Number(process.env.SESSION_TTL_HOURS ?? DEFAULT_TTL_HOURS);
}

export async function readSessionToken() {
  const cookieStore = await cookies();
  return cookieStore.get(getSessionCookieName())?.value ?? null;
}

export async function writeSessionToken(token: string, expiresAt: Date) {
  const cookieStore = await cookies();

  cookieStore.set(getSessionCookieName(), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionToken() {
  const cookieStore = await cookies();
  cookieStore.delete(getSessionCookieName());
}
