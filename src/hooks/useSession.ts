"use client";

/**
 * What this file does:
 * Reads the current signed-in user from the session API.
 * What calls it:
 * Client dashboard components can use this when they need session data outside server props.
 * What it calls:
 * apiFetch() and React Query's useQuery().
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Duplicating role and user state in local storage instead of treating the server session as the source of truth.
 */

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/hooks/apiClient";
import type { SessionUser } from "@/lib/types/domain";

export function useSessionQuery() {
  return useQuery({
    queryKey: ["session"],
    queryFn: () => apiFetch<SessionUser>("/api/session"),
  });
}
