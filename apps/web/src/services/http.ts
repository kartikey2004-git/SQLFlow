import { API_URL } from "@/lib/config";

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const REQUEST_TIMEOUT_MS = 30_000;

const friendlyStatusMessage = (status: number): string => {
  if (status === 429) return "Too many requests. Please wait a moment and try again.";
  if (status >= 500) return "The server is temporarily unavailable. Please try again.";

  return `Request failed (${status})`;
};

export const apiRequest = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    signal,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });

  if (response.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.assign(`/login?next=${next}`);
  }

  const type = response.headers.get("content-type") ?? "";

  if (!type.includes("application/json")) {
    throw new ApiRequestError(friendlyStatusMessage(response.status), response.status);
  }

  let result: ApiEnvelope<T>;

  try {
    result = await response.json();
  } catch {
    throw new ApiRequestError(friendlyStatusMessage(response.status), response.status);
  }

  if (!response.ok || !result.success) {
    throw new ApiRequestError(result.message || friendlyStatusMessage(response.status), response.status);
  }

  return result.data;
};
