/**
 * What this file does:
 * Loads the session and document id for the document detail screen.
 * What calls it:
 * Next.js routes "/documents/[documentId]" here.
 * What it calls:
 * requirePageSession() and the DocumentDetailClient component.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Trusting the client to decide whether the current user can read this document.
 */

import { DocumentDetailClient } from "@/components/documentDetailClient";
import { requirePageSession } from "@/lib/auth/guards";

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const session = await requirePageSession("document:read");
  const { documentId } = await params;

  return <DocumentDetailClient documentId={documentId} session={session} />;
}
