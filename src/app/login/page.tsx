"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthProvider";
import { ApiError } from "@/lib/api";

interface ValidationDetail {
  path?: string | (string | number)[];
  message?: string;
}

function formatErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) {
    return "An unexpected error occurred. Please try again.";
  }

  switch (err.code) {
    case "UNAUTHORIZED":
      return "Invalid email, password, or tenant slug.";
    case "USER_INACTIVE":
      return "Your user account is inactive. Please contact your administrator.";
    case "TENANT_INACTIVE":
      return "This tenant organization is currently inactive.";
    case "TOO_MANY_REQUESTS":
      return "Too many login attempts. Please try again later.";
    case "NETWORK_ERROR":
      return err.message;
    case "VALIDATION_ERROR": {
      if (Array.isArray(err.details) && err.details.length > 0) {
        const messages = (err.details as ValidationDetail[])
          .map((d) => {
            const field = Array.isArray(d.path) ? d.path.join(".") : d.path;
            return field && d.message ? `${field}: ${d.message}` : d.message;
          })
          .filter(Boolean);
        if (messages.length > 0) return messages.join(" ");
      }
      return err.message;
    }
    default:
      return err.message;
  }
}

export default function LoginPage() {
  const { me, loading, login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [tenantSlug, setTenantSlug] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [slowMessage, setSlowMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && me) {
      router.replace("/dashboard");
    }
  }, [loading, me, router]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSlowMessage(null);
    setSubmitting(true);

    try {
      await login(
        email.trim(),
        password,
        tenantSlug.trim() || undefined,
        () => setSlowMessage("Waking up the server, this can take up to a minute...")
      );
      router.replace("/dashboard");
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
      setSlowMessage(null);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-indigo-50/50 px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-md sm:p-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Sign in</h1>
          <p className="mt-1 text-sm text-gray-600">
            Access your Multi-Tenant SaaS workspace
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-gray-700"
            >
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="you@company.test"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-gray-700"
            >
              Password
            </label>
            <div className="relative mt-1">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="block w-full rounded-md border border-gray-300 py-2 pl-3 pr-10 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-700 focus:outline-none"
              >
                {showPassword ? (
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                    />
                  </svg>
                ) : (
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="tenantSlug"
              className="block text-sm font-medium text-gray-700"
            >
              Tenant slug <span className="text-gray-400">(optional)</span>
            </label>
            <input
              id="tenantSlug"
              name="tenantSlug"
              type="text"
              autoComplete="organization"
              value={tenantSlug}
              onChange={(e) => setTenantSlug(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="e.g. acme"
            />
            <p className="mt-1 text-xs text-gray-500">
              Leave the tenant slug empty if you are the platform Super Admin.
            </p>
          </div>

          {slowMessage && (
            <div
              role="status"
              className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              {slowMessage}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                aria-hidden="true"
              />
            )}
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
          <p className="font-semibold text-gray-900">Demo accounts</p>
          <ul className="mt-1.5 space-y-1">
            <li>
              <span className="font-medium">Super Admin:</span>{" "}
              <code>superadmin@platform.test</code> (no slug)
            </li>
            <li>
              <span className="font-medium">Acme (Basic):</span>{" "}
              <code>admin@acme.test</code>, <code>user@acme.test</code> (slug:{" "}
              <code>acme</code>)
            </li>
            <li>
              <span className="font-medium">Globex (Pro):</span>{" "}
              <code>admin@globex.test</code>, <code>user@globex.test</code> (slug:{" "}
              <code>globex</code>)
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
