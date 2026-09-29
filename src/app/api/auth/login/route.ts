/**
 * What this file does:
 * Authenticates a user, creates a server-side session, and writes the session cookie.
 * What calls it:
 * The login page posts credentials to this route.
 * What it calls:
 * loginSchema, authService.ts, session.ts, and response helpers.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning a token to the client and asking the browser to store it manually instead of writing an httpOnly cookie here.
 */

import { parseJsonBody } from "@/lib/http/request";
import { handleRouteError, jsonOk } from "@/lib/http/response";
import { loginSchema } from "@/lib/validation/authSchemas";
import { writeSessionToken } from "@/lib/auth/session";
import { makeAuthService } from "@/services/authService";

export async function POST(request: Request) {
  try {
    const input = await parseJsonBody(request, loginSchema);
    const authService = makeAuthService();
    const result = await authService.authenticate(input);

    await writeSessionToken(result.token, result.expiresAt);

    return jsonOk({
      user: result.user,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
