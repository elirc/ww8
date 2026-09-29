"use client";

/**
 * What this file does:
 * Renders the sign-in screen for the seeded demo users.
 * What calls it:
 * Next.js routes "/login" here.
 * What it calls:
 * The auth login route through fetch.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Posting credentials directly from server components instead of keeping the login form interactive on the client.
 */

import { useState } from "react";

const demoUsers = [
  "admin@example.com / password123",
  "ops@example.com / password123",
  "reviewer@example.com / password123",
  "viewer@example.com / password123",
];

export default function LoginPage() {
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[2.5rem] border border-white/70 bg-white/70 shadow-2xl shadow-orange-100 backdrop-blur lg:grid-cols-[1.05fr_0.95fr]">
        <section className="bg-[linear-gradient(160deg,_rgba(15,118,110,0.92),_rgba(23,37,84,0.92))] p-10 text-white">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-teal-100">
            LedgerFlow
          </p>
          <h1 className="mt-5 font-[family-name:var(--font-display)] text-5xl leading-tight">
            Review extracted documents with explicit backend boundaries.
          </h1>
          <p className="mt-6 max-w-lg text-sm leading-7 text-teal-50/90">
            Upload files, queue extraction jobs, correct structured outputs, version approved data, and export downstream.
          </p>
        </section>

        <section className="p-10">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-slate-500">
            Sign in
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-display)] text-3xl text-slate-900">
            Use one of the seeded users
          </h2>

          <ul className="mt-6 space-y-2 rounded-3xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
            {demoUsers.map((user) => (
              <li key={user}>{user}</li>
            ))}
          </ul>

          <form
            className="mt-8 space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              setIsSubmitting(true);
              setError(null);

              const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ email, password }),
              });

              const payload = (await response.json()) as
                | { data: unknown }
                | { error: { message: string } };

              setIsSubmitting(false);

              if (!response.ok) {
                setError("error" in payload ? payload.error.message : "Unable to sign in");
                return;
              }

              window.location.href = "/documents";
            }}
          >
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
              onChange={(event) => setEmail(event.target.value)}
              value={email}
            />
            <input
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              value={password}
            />
            <button
              className="w-full rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:bg-slate-400"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </button>
            {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          </form>
        </section>
      </div>
    </main>
  );
}
