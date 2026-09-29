/**
 * What this file does:
 * Returns the current authenticated user for the client-side app shell.
 * What calls it:
 * useSessionQuery() requests this route.
 * What it calls:
 * requireApiSession() and response helpers.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning cached session data from the client instead of resolving the current server session here.
 */

import { requireApiSession } from "@/lib/auth/guards";
import { handleRouteError, jsonOk } from "@/lib/http/response";

export async function GET() {
  try {
    const session = await requireApiSession("session:read");
    return jsonOk(session);
  } catch (error) {
    return handleRouteError(error);
  }
}
