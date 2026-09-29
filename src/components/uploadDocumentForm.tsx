"use client";

/**
 * What this file does:
 * Provides the upload form that starts a new document pipeline record.
 * What calls it:
 * documentDashboard.tsx renders this for roles allowed to create documents.
 * What it calls:
 * useCreateDocumentMutation() from the document hooks module.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Submitting the form without guarding against a missing file, which creates confusing server-side failures.
 */

import { useState } from "react";
import type { UserRole } from "@/lib/types/domain";
import { useCreateDocumentMutation } from "@/hooks/useDocuments";

export function UploadDocumentForm({ role }: { role: UserRole }) {
  const createDocumentMutation = useCreateDocumentMutation();
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);

  if (role === "VIEWER") {
    return null;
  }

  return (
    <form
      className="rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-sm backdrop-blur"
      onSubmit={(event) => {
        event.preventDefault();

        if (!file) {
          return;
        }

        createDocumentMutation.mutate(
          { title, file },
          {
            onSuccess: () => {
              setTitle("");
              setFile(null);
            },
          },
        );
      }}
    >
      <div className="flex flex-col gap-2">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
          Intake
        </p>
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-slate-900">
          Upload a source PDF or image
        </h2>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-[1.3fr_1fr_auto]">
        <input
          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none ring-0 transition focus:border-slate-400"
          placeholder="Vendor invoice for March PO close"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <input
          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
          type="file"
          accept=".pdf,image/png,image/jpeg,image/webp"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <button
          className="rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
          disabled={createDocumentMutation.isPending || !title || !file}
          type="submit"
        >
          {createDocumentMutation.isPending ? "Uploading..." : "Upload"}
        </button>
      </div>

      {createDocumentMutation.error ? (
        <p className="mt-3 text-sm text-rose-600">{createDocumentMutation.error.message}</p>
      ) : null}
    </form>
  );
}
