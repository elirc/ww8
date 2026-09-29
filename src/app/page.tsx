/**
 * What this file does:
 * Redirects users to the right starting page based on whether a server session exists.
 * What calls it:
 * Next.js routes requests to this page for "/".
 * What it calls:
 * readSessionToken() and Next's redirect().
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Making the redirect decision in the client, which causes a flash of the wrong page and weakens the auth boundary.
 */

import { redirect } from "next/navigation";
import { readSessionToken } from "@/lib/auth/session";

export default async function HomePage() {
  const token = await readSessionToken();
  redirect(token ? "/documents" : "/login");
}
