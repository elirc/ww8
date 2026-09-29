"use client";

/**
 * What this file does:
 * Renders the main dashboard list view for documents plus intake actions.
 * What calls it:
 * src/app/(dashboard)/documents/page.tsx renders this component.
 * What it calls:
 * useDocumentsQuery(), UploadDocumentForm, and StatusBadge.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Putting fetch logic in the page component and making it hard to reuse or refetch after mutations.
 */

import Link from "next/link";
import { UploadDocumentForm } from "@/components/uploadDocumentForm";
import { StatusBadge } from "@/components/statusBadge";
import { useDocumentsQuery } from "@/hooks/useDocuments";
import type { SessionUser } from "@/lib/types/domain";

export function DocumentDashboard({ session }: { session: SessionUser }) {
  const documentsQuery = useDocumentsQuery();

  return (
    <div className="space-y-8">
      <section className="rounded-[2.4rem] border border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(255,237,213,0.8),_rgba(255,255,255,0.95)_45%,_rgba(224,242,254,0.8)_100%)] p-8 shadow-sm">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-slate-500">
          Document Pipeline
        </p>
        <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-4xl text-slate-900">
              Upload, extract, review, version, export.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">
              This v1 favors explicit service boundaries, role-aware APIs, and a worker seam you can replace with a real queue later.
            </p>
          </div>
          <div className="rounded-2xl border border-white/60 bg-white/60 px-4 py-3 text-sm text-slate-700 shadow-sm">
            Signed in as <span className="font-semibold">{session.name}</span> ({session.role})
          </div>
        </div>
      </section>

      <UploadDocumentForm role={session.role} />

      <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-sm backdrop-blur">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
              Queue
            </p>
            <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl text-slate-900">
              Documents in flight
            </h2>
          </div>
        </div>

        <div className="mt-5 overflow-hidden rounded-3xl border border-slate-100">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50/80">
              <tr className="text-left text-xs uppercase tracking-[0.2em] text-slate-500">
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Latest Job</th>
                <th className="px-4 py-3">Latest Approved</th>
                <th className="px-4 py-3">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {documentsQuery.data?.map((document) => (
                <tr key={document.id} className="transition hover:bg-slate-50/70">
                  <td className="px-4 py-4">
                    <Link
                      className="font-semibold text-slate-900 transition hover:text-sky-700"
                      href={`/documents/${document.id}`}
                    >
                      {document.title}
                    </Link>
                    <p className="mt-1 text-sm text-slate-500">{document.sourceFilename}</p>
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={document.status} />
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={document.latestJobStatus} />
                  </td>
                  <td className="px-4 py-4 text-sm text-slate-700">
                    {document.latestApprovedVersionNumber
                      ? `v${document.latestApprovedVersionNumber}`
                      : "Not approved"}
                  </td>
                  <td className="px-4 py-4 text-sm text-slate-700">
                    {document.uploadedBy.name}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!documentsQuery.data?.length && !documentsQuery.isLoading ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              No documents yet. Upload a file to start the pipeline.
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
