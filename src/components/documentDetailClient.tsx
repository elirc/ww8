"use client";

/**
 * What this file does:
 * Shows the detail view for one document, including jobs, versions, exports, and reviewer actions.
 * What calls it:
 * src/app/(dashboard)/documents/[documentId]/page.tsx renders this component.
 * What it calls:
 * useDocumentDetailQuery(), mutation hooks, StatusBadge, and ReviewVersionForm.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Repeating role checks in every button without also enforcing them on the server.
 */

import Link from "next/link";
import { ReviewVersionForm } from "@/components/reviewVersionForm";
import { StatusBadge } from "@/components/statusBadge";
import {
  useDocumentDetailQuery,
  useExportDocumentMutation,
  useRequestExtractionMutation,
  useRunWorkerMutation,
} from "@/hooks/useDocuments";
import type { SessionUser } from "@/lib/types/domain";

export function DocumentDetailClient({
  documentId,
  session,
}: {
  documentId: string;
  session: SessionUser;
}) {
  const documentQuery = useDocumentDetailQuery(documentId);
  const requestExtractionMutation = useRequestExtractionMutation(documentId);
  const exportDocumentMutation = useExportDocumentMutation(documentId);
  const runWorkerMutation = useRunWorkerMutation();
  const document = documentQuery.data;
  const latestVersion = document?.versions[0] ?? null;

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <Link className="transition hover:text-slate-900" href="/documents">
          Back to queue
        </Link>
        <span>/</span>
        <span>{document?.title ?? "Loading..."}</span>
      </div>

      <section className="rounded-[2.4rem] border border-slate-200 bg-white/90 p-8 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
              Document
            </p>
            <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl text-slate-900">
              {document?.title ?? "Loading document..."}
            </h1>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              Source file: {document?.sourceFilename} {document ? `- ${document.storagePath}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={document?.status ?? null} />
            {(session.role === "ADMIN" || session.role === "OPS") && document ? (
              <button
                className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
                onClick={() => requestExtractionMutation.mutate("demo-extractor-v1")}
                type="button"
              >
                Queue extraction
              </button>
            ) : null}
            {(session.role === "ADMIN" || session.role === "OPS") && document ? (
              <button
                className="rounded-2xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                onClick={() => runWorkerMutation.mutate()}
                type="button"
              >
                Run worker once
              </button>
            ) : null}
            {(session.role === "ADMIN" || session.role === "OPS") && document ? (
              <>
                <button
                  className="rounded-2xl border border-emerald-300 px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
                  onClick={() => exportDocumentMutation.mutate("ERP_JSON")}
                  type="button"
                >
                  Export ERP JSON
                </button>
                <button
                  className="rounded-2xl border border-sky-300 px-4 py-3 text-sm font-semibold text-sky-700 transition hover:bg-sky-50"
                  onClick={() => exportDocumentMutation.mutate("DATA_WAREHOUSE_CSV")}
                  type="button"
                >
                  Export Warehouse CSV
                </button>
              </>
            ) : null}
          </div>
        </div>
      </section>

      <ReviewVersionForm
        documentId={documentId}
        latestVersion={latestVersion}
        role={session.role}
      />

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-sm">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
            Versions
          </p>
          <div className="mt-5 space-y-4">
            {document?.versions.map((version) => (
              <article key={version.id} className="rounded-3xl border border-slate-100 bg-slate-50/80 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-slate-900">
                      Version {version.versionNumber} - {version.source.replaceAll("_", " ")}
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Created by {version.createdBy.name} on{" "}
                      {new Date(version.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <StatusBadge status={version.status} />
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-700">
                    <p className="font-semibold text-slate-900">Header</p>
                    <p>Vendor: {version.extractedData.vendorName}</p>
                    <p>Invoice: {version.extractedData.invoiceNumber}</p>
                    <p>Total: {version.extractedData.currency} {version.extractedData.totalAmount}</p>
                  </div>
                  <div className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-700">
                    <p className="font-semibold text-slate-900">Confidence</p>
                    <p>Overall: {(version.extractedData.confidenceSummary.overall * 100).toFixed(0)}%</p>
                    <p>Reviewed by: {version.reviewedBy?.name ?? "Not yet approved"}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="space-y-6">
          <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-sm">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
              Jobs
            </p>
            <div className="mt-5 space-y-3">
              {document?.jobs.map((job) => (
                <div key={job.id} className="rounded-3xl border border-slate-100 bg-slate-50/80 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-slate-900">{job.extractorVersion}</span>
                    <StatusBadge status={job.status} />
                  </div>
                  <p className="mt-2 text-sm text-slate-500">
                    Requested by {job.requestedBy.name} - attempts {job.attempts}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-sm">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
              Exports
            </p>
            <div className="mt-5 space-y-3">
              {document?.exports.map((run) => (
                <div key={run.id} className="rounded-3xl border border-slate-100 bg-slate-50/80 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-slate-900">{run.destination}</span>
                    <StatusBadge status={run.status} />
                  </div>
                  <p className="mt-2 text-sm text-slate-500">
                    Ref: {run.externalReference ?? "pending"} -{" "}
                    {new Date(run.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

