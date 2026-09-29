"use client";

/**
 * What this file does:
 * Provides the shared React Query client for all interactive dashboard pages.
 * What calls it:
 * src/app/layout.tsx wraps the app tree with this provider.
 * What it calls:
 * QueryClientProvider and ReactQueryDevtools.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Recreating the QueryClient on every render, which silently wipes cache state.
 */

import { useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
