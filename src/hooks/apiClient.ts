/**
 * What this file does:
 * Implements a tiny typed fetch wrapper for the REST API routes.
 * What calls it:
 * React Query hooks in src/hooks use apiFetch() and apiFetchFormData().
 * What it calls:
 * The browser fetch API.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Assuming every non-200 response is JSON with the same shape and crashing on error parsing.
 */

type ApiEnvelope<T> = {
  data: T;
};

type ApiErrorEnvelope = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiEnvelope<T> | ApiErrorEnvelope;

  if (!response.ok) {
    const error = "error" in payload ? payload.error : undefined;
    throw new ApiClientError(
      error?.message ?? "Request failed",
      response.status,
      error?.code ?? "UNKNOWN_ERROR",
      error?.details,
    );
  }

  return (payload as ApiEnvelope<T>).data;
}

export async function apiFetch<T>(input: RequestInfo, init?: RequestInit) {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  return parseResponse<T>(response);
}

export async function apiFetchFormData<T>(input: RequestInfo, body: FormData) {
  const response = await fetch(input, {
    method: "POST",
    body,
  });

  return parseResponse<T>(response);
}
