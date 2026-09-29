"use client";

/**
 * What this file does:
 * Runs the logout mutation and redirects the user back to the login page.
 * What calls it:
 * The dashboard layout renders this control in the top navigation.
 * What it calls:
 * useLogoutMutation() and window.location.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Clearing only client state on logout while leaving the server session alive.
 */

import { useLogoutMutation } from "@/hooks/useDocuments";

export function LogoutButton() {
  const logoutMutation = useLogoutMutation();

  return (
    <button
      className="rounded-2xl border border-slate-300 bg-white/70 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white"
      onClick={() =>
        logoutMutation.mutate(undefined, {
          onSuccess: () => {
            window.location.href = "/login";
          },
        })
      }
      type="button"
    >
      Sign out
    </button>
  );
}
