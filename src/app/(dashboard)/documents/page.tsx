/**
 * What this file does:
 * Loads the signed-in session for the document dashboard screen.
 * What calls it:
 * Next.js routes "/documents" here.
 * What it calls:
 * requirePageSession() and the DocumentDashboard client component.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Fetching the signed-in user again on the client when the server already has it.
 */

import { DocumentDashboard } from "@/components/documentDashboard";
import { requirePageSession } from "@/lib/auth/guards";

export default async function DocumentsPage() {
  const session = await requirePageSession("document:read");
  return <DocumentDashboard session={session} />;
}
