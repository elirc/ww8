/**
 * What this file does:
 * Revokes the current session and clears the auth cookie.
 * What calls it:
 * LogoutButton posts to this route.
 * What it calls:
 * session.ts and authService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Clearing the cookie without revoking the server-side session row.
 */

import { clearSessionToken, readSessionToken } from "@/lib/auth/session";
import { handleRouteError, jsonOk } from "@/lib/http/response";
import { makeAuthService } from "@/services/authService";

export async function POST() {
  try {
    const authService = makeAuthService();
    const token = await readSessionToken();
    await authService.logout(token);
    await clearSessionToken();

    return jsonOk({ success: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
