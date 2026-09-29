/**
 * What this file does:
 * Renders consistent visual treatment for status values across documents, jobs, and exports.
 * What calls it:
 * Dashboard and detail components render StatusBadge for every lifecycle state.
 * What it calls:
 * Only local style maps.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Spreading color logic inline across multiple components until status meaning becomes inconsistent.
 */

import clsx from "clsx";

const toneMap: Record<string, string> = {
  UPLOADED: "bg-slate-200 text-slate-700",
  PROCESSING: "bg-amber-200 text-amber-900",
  READY_FOR_REVIEW: "bg-sky-200 text-sky-900",
  APPROVED: "bg-emerald-200 text-emerald-900",
  EXPORTED: "bg-violet-200 text-violet-900",
  FAILED: "bg-rose-200 text-rose-900",
  QUEUED: "bg-slate-200 text-slate-700",
  RUNNING: "bg-amber-200 text-amber-900",
  SUCCEEDED: "bg-emerald-200 text-emerald-900",
  DRAFT: "bg-slate-200 text-slate-700",
  SUPERSEDED: "bg-zinc-200 text-zinc-700",
  PENDING: "bg-amber-200 text-amber-900",
  CANCELLED: "bg-zinc-200 text-zinc-700",
};

export function StatusBadge({ status }: { status: string | null }) {
  if (!status) {
    return <span className="text-sm text-slate-500">None</span>;
  }

  return (
    <span
      className={clsx(
        "inline-flex rounded-full px-3 py-1 text-xs font-semibold tracking-[0.18em] uppercase",
        toneMap[status] ?? "bg-slate-200 text-slate-700",
      )}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}
