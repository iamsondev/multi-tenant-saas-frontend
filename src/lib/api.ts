import type { ApiErrorBody, ApiSuccess } from "./types";

const TOKEN_STORAGE_KEY = "saas_auth_token";
const ACTING_TENANT_STORAGE_KEY = "saas_acting_tenant_id";
const SLOW_REQUEST_MS = 4000;

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers a callback invoked when any non-login request receives 401.
 * Used by AuthProvider to clear auth state and redirect to /login.
 */
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

// Trade-off: storing JWTs in localStorage is simple for a separate-origin SPA,
// but it is readable by XSS. An httpOnly cookie would be safer in production.
export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors (e.g. SSR or restricted browser privacy mode)
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getActingTenantId(): string | null {
  try {
    return window.localStorage.getItem(ACTING_TENANT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setActingTenantId(tenantId: string | null): void {
  try {
    if (tenantId) {
      window.localStorage.setItem(ACTING_TENANT_STORAGE_KEY, tenantId);
    } else {
      window.localStorage.removeItem(ACTING_TENANT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function getBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  if (!raw) {
    throw new ApiError(
      0,
      "CONFIG_ERROR",
      "NEXT_PUBLIC_API_URL is not configured. Set it in .env.local."
    );
  }
  return raw.replace(/\/+$/, "");
}

function isTenantScopedPath(path: string): boolean {
  return (
    path.startsWith("/api/users") ||
    path.startsWith("/api/projects") ||
    path.startsWith("/api/tasks")
  );
}

function buildHeaders(path: string, hasBody: boolean, extra?: HeadersInit): Headers {
  const headers = new Headers(extra);

  if (hasBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // Only send X-Tenant-ID on tenant-scoped routes; non-super-admins should never have this set.
  const actingTenantId = getActingTenantId();
  if (actingTenantId && isTenantScopedPath(path) && !headers.has("X-Tenant-ID")) {
    headers.set("X-Tenant-ID", actingTenantId);
  }

  return headers;
}

export interface ApiFetchOptions extends RequestInit {
  onSlow?: () => void;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<ApiSuccess<T>> {
  const { onSlow, headers: extraHeaders, ...fetchOptions } = options;
  const url = `${getBaseUrl()}${path}`;
  const headers = buildHeaders(path, fetchOptions.body !== undefined, extraHeaders);

  let slowTimer: ReturnType<typeof setTimeout> | null = null;
  if (onSlow) {
    slowTimer = setTimeout(() => {
      onSlow();
    }, SLOW_REQUEST_MS);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers,
    });
  } catch {
    if (slowTimer) clearTimeout(slowTimer);
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the server. Please check your connection and try again."
    );
  } finally {
    if (slowTimer) clearTimeout(slowTimer);
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/api/auth/login")) {
      clearToken();
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }

    const errorBody = parsed as Partial<ApiErrorBody> | null;
    const code = errorBody?.error?.code ?? "HTTP_ERROR";
    const details = errorBody?.error?.details ?? null;
    const message =
      response.status === 429
        ? "Too many attempts, try again later."
        : errorBody?.error?.message ?? `Request failed with status ${response.status}`;

    throw new ApiError(response.status, code, message, details);
  }

  return parsed as ApiSuccess<T>;
}

/**
 * Downloads a file (e.g., CSV export) using the same auth and tenant headers.
 * Uses the provided filename because Content-Disposition is not exposed via CORS.
 */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const url = `${getBaseUrl()}${path}`;
  const headers = buildHeaders(path, false);

  let response: Response;
  try {
    response = await fetch(url, { method: "GET", headers });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the server. Please check your connection and try again."
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearToken();
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }

    let parsed: Partial<ApiErrorBody> | null = null;
    try {
      parsed = (await response.json()) as Partial<ApiErrorBody>;
    } catch {
      parsed = null;
    }

    const code = parsed?.error?.code ?? "HTTP_ERROR";
    const details = parsed?.error?.details ?? null;
    const message =
      response.status === 429
        ? "Too many attempts, try again later."
        : parsed?.error?.message ?? `Download failed with status ${response.status}`;

    throw new ApiError(response.status, code, message, details);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
