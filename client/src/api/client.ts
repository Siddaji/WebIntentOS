import { API_BASE_URL } from "../config/api";
import type { ApiError, ApiSuccess } from "../types/auth";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (!headers.has("Authorization")) {
    const token = localStorage.getItem("webintentos.auth.token");
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<T>
    | ApiError
    | null;

  if (!response.ok) {
    throw new ApiRequestError(
      payload && !payload.success
        ? payload.message
        : "The request could not be completed",
      response.status,
    );
  }

  if (!payload || !payload.success) {
    throw new ApiRequestError("The server returned an invalid response", 502);
  }

  return payload.data;
}
