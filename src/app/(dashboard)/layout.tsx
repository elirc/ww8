/**
 * What this file does:
 * Protects all dashboard routes and renders the shared authenticated shell.
 * What calls it:
 * Next.js wraps every route under src/app/(dashboard) with this layout.
 * What it calls:
 * requirePageSession() and LogoutButton.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Trusting client-side route guards instead of enforcing the page-level auth check on the server.
 */

import Link from "next/link";
import { requirePageSession } from "@/lib/auth/guards";
import { LogoutButton } from "@/components/logoutButton";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requirePageSession("document:read");

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/40 bg-white/50 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-4">
          <Link
            className="font-[family-name:var(--font-display)] text-2xl tracking-tight text-slate-900"
            href="/documents"
          >
            LedgerFlow
          </Link>
          <div className="flex items-center gap-4">
            <div className="hidden rounded-2xl bg-white/70 px-4 py-2 text-sm text-slate-600 md:block">
              {session.email}
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-6 py-10">{children}</main>
    </div>
  );
}
