"use client";

/**
 * What this file does:
 * Lets reviewers correct an extracted payload and create a new version.
 * What calls it:
 * documentDetailClient.tsx renders this when a document has a latest version.
 * What it calls:
 * useCreateCorrectedVersionMutation() and the latest version payload from the detail query.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Sending only changed fields instead of a complete payload, which makes version history incomplete and hard to replay.
 */

import { useState } from "react";
import type { DocumentExtractionPayload, ExtractionVersionSummary, UserRole } from "@/lib/types/domain";
import { useCreateCorrectedVersionMutation } from "@/hooks/useDocuments";

function formatLineItems(lineItems: DocumentExtractionPayload["lineItems"]) {
  return JSON.stringify(lineItems, null, 2);
}

function ReviewVersionEditor({
  documentId,
  latestVersion,
}: {
  documentId: string;
  latestVersion: ExtractionVersionSummary;
}) {
  const createCorrectedVersionMutation = useCreateCorrectedVersionMutation(documentId);
  const [vendorName, setVendorName] = useState(latestVersion.extractedData.vendorName);
  const [invoiceNumber, setInvoiceNumber] = useState(
    latestVersion.extractedData.invoiceNumber,
  );
  const [issueDate, setIssueDate] = useState(latestVersion.extractedData.issueDate);
  const [dueDate, setDueDate] = useState(latestVersion.extractedData.dueDate ?? "");
  const [totalAmount, setTotalAmount] = useState(
    String(latestVersion.extractedData.totalAmount),
  );
  const [currency, setCurrency] = useState(latestVersion.extractedData.currency);
  const [lineItemsJson, setLineItemsJson] = useState(
    formatLineItems(latestVersion.extractedData.lineItems),
  );
  const [notesText, setNotesText] = useState(
    latestVersion.extractedData.notes.join("\n"),
  );

  return (
    <form
      className="rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();

        createCorrectedVersionMutation.mutate({
          baseVersionId: latestVersion.id,
          approve: true,
          extractedData: {
            vendorName,
            invoiceNumber,
            issueDate,
            dueDate: dueDate || null,
            totalAmount: Number(totalAmount),
            currency,
            lineItems: JSON.parse(lineItemsJson) as DocumentExtractionPayload["lineItems"],
            confidenceSummary: {
              overall: 1,
              fields: [
                { name: "vendorName", confidence: 1 },
                { name: "invoiceNumber", confidence: 1 },
                { name: "issueDate", confidence: 1 },
                { name: "totalAmount", confidence: 1 },
              ],
            },
            notes: notesText
              .split("\n")
              .map((note) => note.trim())
              .filter(Boolean),
          },
        });
      }}
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
            Review
          </p>
          <h3 className="mt-2 font-[family-name:var(--font-display)] text-2xl text-slate-900">
            Create corrected version from v{latestVersion.versionNumber}
          </h3>
        </div>
        <button
          className="rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:bg-emerald-300"
          disabled={createCorrectedVersionMutation.isPending}
          type="submit"
        >
          {createCorrectedVersionMutation.isPending ? "Saving..." : "Approve corrected version"}
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <input className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" value={vendorName} onChange={(event) => setVendorName(event.target.value)} />
        <input className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} />
        <input className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} />
        <input className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        <input className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" type="number" step="0.01" value={totalAmount} onChange={(event) => setTotalAmount(event.target.value)} />
        <input className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <textarea className="min-h-52 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-sm" value={lineItemsJson} onChange={(event) => setLineItemsJson(event.target.value)} />
        <textarea className="min-h-52 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" value={notesText} onChange={(event) => setNotesText(event.target.value)} />
      </div>

      {createCorrectedVersionMutation.error ? (
        <p className="mt-3 text-sm text-rose-600">{createCorrectedVersionMutation.error.message}</p>
      ) : null}
    </form>
  );
}

export function ReviewVersionForm({
  documentId,
  role,
  latestVersion,
}: {
  documentId: string;
  role: UserRole;
  latestVersion: ExtractionVersionSummary | null;
}) {
  if (!latestVersion || (role !== "ADMIN" && role !== "REVIEWER")) {
    return null;
  }

  return <ReviewVersionEditor documentId={documentId} key={latestVersion.id} latestVersion={latestVersion} />;
}
