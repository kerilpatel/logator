import { clearToken, getToken } from "@/auth/token-storage";

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export class ApiError extends Error {
  status: number;
  /** Field-keyed messages from DRF, when the response carried them. */
  fields: Record<string, string[]>;

  constructor(status: number, message: string, fields: Record<string, string[]> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields;
  }

  /** First message for a field, or undefined. */
  fieldError(name: string): string | undefined {
    return this.fields[name]?.[0];
  }
}

/** DRF reports errors as {detail}, {field: [msg]}, or a bare list. */
function parseError(status: number, body: unknown): ApiError {
  if (typeof body === "string" && body) return new ApiError(status, body);

  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;

    if (typeof record.detail === "string") {
      return new ApiError(status, record.detail);
    }

    const fields: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(record)) {
      if (Array.isArray(value)) fields[key] = value.map(String);
      else if (typeof value === "string") fields[key] = [value];
    }

    const first = Object.entries(fields)[0];
    if (first) {
      const [field, messages] = first;
      const prefix = field === "non_field_errors" ? "" : `${field}: `;
      return new ApiError(status, `${prefix}${messages[0]}`, fields);
    }
  }

  return new ApiError(status, `Request failed with status ${status}`);
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | string[] | undefined>;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, params, headers, ...rest } = options;

  const url = new URL(`${BASE_URL}${path}`, window.location.origin);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === "") continue;
      url.searchParams.set(key, Array.isArray(value) ? value.join(",") : String(value));
    }
  }

  const token = getToken();
  const response = await fetch(url.toString(), {
    ...rest,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Token ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    // A rejected token is unrecoverable; drop it so the app returns to login
    // rather than looping on failed requests.
    if (response.status === 401 && token) {
      clearToken();
      window.dispatchEvent(new Event("logator:unauthorized"));
    }
    throw parseError(response.status, payload);
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "DELETE" }),
};
