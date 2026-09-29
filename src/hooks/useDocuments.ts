"use client";

/**
 * What this file does:
 * Contains the React Query hooks for document CRUD, review, export, and worker actions.
 * What calls it:
 * Dashboard and document detail components use these hooks.
 * What it calls:
 * apiClient.ts, React Query mutation/query utilities, and Next router refresh.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Forgetting to invalidate both list and detail queries after mutations, leaving the UI stale and misleading.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiFetchFormData } from "@/hooks/apiClient";
import type {
  DocumentDetail,
  DocumentExtractionPayload,
  DocumentListItem,
  ExportDestination,
} from "@/lib/types/domain";

export function useDocumentsQuery() {
  return useQuery({
    queryKey: ["documents"],
    queryFn: () => apiFetch<DocumentListItem[]>("/api/documents"),
  });
}

export function useDocumentDetailQuery(documentId: string) {
  return useQuery({
    queryKey: ["documents", documentId],
    queryFn: () => apiFetch<DocumentDetail>(`/api/documents/${documentId}`),
    enabled: Boolean(documentId),
  });
}

export function useCreateDocumentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { title: string; file: File }) => {
      const formData = new FormData();
      formData.set("title", input.title);
      formData.set("file", input.file);
      return apiFetchFormData<{ id: string; title: string; status: string }>(
        "/api/documents",
        formData,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
  });
}

export function useRequestExtractionMutation(documentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (extractorVersion: string) =>
      apiFetch(`/api/documents/${documentId}/jobs`, {
        method: "POST",
        body: JSON.stringify({ extractorVersion }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["documents", documentId] });
    },
  });
}

export function useCreateCorrectedVersionMutation(documentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      baseVersionId?: string;
      approve: boolean;
      extractedData: DocumentExtractionPayload;
    }) =>
      apiFetch(`/api/documents/${documentId}/versions`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["documents", documentId] });
    },
  });
}

export function useExportDocumentMutation(documentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (destination: ExportDestination) =>
      apiFetch(`/api/documents/${documentId}/exports`, {
        method: "POST",
        body: JSON.stringify({ destination }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["documents", documentId] });
    },
  });
}

export function useRunWorkerMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch("/api/admin/worker/run-once", {
        method: "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
  });
}

export function useLogoutMutation() {
  return useMutation({
    mutationFn: () =>
      apiFetch("/api/auth/logout", {
        method: "POST",
      }),
  });
}
