"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/Badge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Modal } from "@/components/Modal";
import { Notice } from "@/components/Notice";
import { PageGuard } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/context/AuthProvider";
import { ApiError, apiFetch } from "@/lib/api";
import type { PaginationMeta, Plan, Tenant } from "@/lib/types";

const PAGE_LIMIT = 10;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface ValidationDetail {
  path?: string | (string | number)[];
  message?: string;
}

function useDebounce<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function formatPrice(priceCents: number): string {
  if (priceCents === 0) return "Free";
  return `$${(priceCents / 100).toFixed(2)}`;
}

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function formatApiError(err: unknown): string {
  if (!(err instanceof ApiError)) {
    return "An unexpected error occurred.";
  }
  if (err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
    const details = (err.details as ValidationDetail[])
      .map((d) => {
        const field = Array.isArray(d.path) ? d.path.join(".") : d.path;
        return field && d.message ? `${field}: ${d.message}` : d.message;
      })
      .filter(Boolean);
    if (details.length > 0) return details.join(" ");
  }
  return err.message;
}

interface CreateTenantModalProps {
  open: boolean;
  plans: Plan[];
  onClose: () => void;
  onCreated: (tenant: Tenant, adminEmail: string | null) => void;
}

function CreateTenantModal({
  open,
  plans,
  onClose,
  onCreated,
}: CreateTenantModalProps) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [planId, setPlanId] = useState("");
  const [createAdmin, setCreateAdmin] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setSlug("");
    setSlugEdited(false);
    setPlanId(plans[0]?.id ?? "");
    setCreateAdmin(false);
    setAdminName("");
    setAdminEmail("");
    setAdminPassword("");
    setShowPassword(false);
    setError(null);
  }, [open, plans]);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugEdited) {
      setSlug(slugifyName(value));
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const normalizedSlug = slug.trim().toLowerCase();

    if (!trimmedName || trimmedName.length > 80) {
      setError("Tenant name must be between 1 and 80 characters.");
      return;
    }
    if (
      normalizedSlug.length < 3 ||
      normalizedSlug.length > 40 ||
      !SLUG_REGEX.test(normalizedSlug)
    ) {
      setError(
        "Slug must be 3-40 characters using lowercase letters, digits, and hyphens (no leading/trailing hyphen)."
      );
      return;
    }
    if (!planId) {
      setError("Please select a subscription plan.");
      return;
    }

    let adminPayload: { name: string; email: string; password: string } | undefined;
    if (createAdmin) {
      const trimmedAdminName = adminName.trim();
      const trimmedAdminEmail = adminEmail.trim();
      if (!trimmedAdminName || trimmedAdminName.length > 80) {
        setError("Admin name must be between 1 and 80 characters.");
        return;
      }
      if (!trimmedAdminEmail || !trimmedAdminEmail.includes("@")) {
        setError("Please enter a valid admin email.");
        return;
      }
      if (adminPassword.length < 8 || adminPassword.length > 128) {
        setError("Admin password must be between 8 and 128 characters.");
        return;
      }
      adminPayload = {
        name: trimmedAdminName,
        email: trimmedAdminEmail,
        password: adminPassword,
      };
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        tenant: Omit<Tenant, "userCount">;
        admin: { id: string; name: string; email: string; role: string } | null;
      }>("/api/admin/tenants", {
        method: "POST",
        body: JSON.stringify({
          name: trimmedName,
          slug: normalizedSlug,
          planId,
          ...(adminPayload ? { admin: adminPayload } : {}),
        }),
      });

      const createdTenant: Tenant = {
        ...res.data.tenant,
        userCount: res.data.admin ? 1 : 0,
      };
      onCreated(createdTenant, res.data.admin?.email ?? null);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} title="New tenant" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="tenant-name"
            className="block text-sm font-medium text-gray-700"
          >
            Organization name
          </label>
          <input
            id="tenant-name"
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="e.g. Stark Industries"
          />
        </div>

        <div>
          <label
            htmlFor="tenant-slug"
            className="block text-sm font-medium text-gray-700"
          >
            Slug
          </label>
          <input
            id="tenant-slug"
            type="text"
            required
            maxLength={40}
            value={slug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value.toLowerCase());
            }}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="e.g. stark-industries"
          />
          <p className="mt-1 text-xs text-gray-500">
            Used at login. Lowercase letters, numbers, and hyphens only.
          </p>
        </div>

        <div>
          <label
            htmlFor="tenant-plan"
            className="block text-sm font-medium text-gray-700"
          >
            Plan
          </label>
          <select
            id="tenant-plan"
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} ({formatPrice(plan.priceCents)})
              </option>
            ))}
          </select>
        </div>

        <div className="border-t border-gray-200 pt-3">
          <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
            <input
              type="checkbox"
              checked={createAdmin}
              onChange={(e) => setCreateAdmin(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            Create the first tenant admin
          </label>

          {createAdmin && (
            <div className="mt-3 space-y-3 rounded-md bg-gray-50 p-3">
              <div>
                <label
                  htmlFor="admin-name"
                  className="block text-xs font-medium text-gray-700"
                >
                  Admin name
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  maxLength={80}
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-gray-700"
                >
                  Admin email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-gray-700"
                >
                  Admin password
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    maxLength={128}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Spinner size="sm" />}
            Create tenant
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminTenantsPage() {
  const { actingTenant, setActingTenant } = useAuth();
  const router = useRouter();

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
  });
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState<"all" | "true" | "false">(
    "all"
  );
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);

  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [editName, setEditName] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [planTenant, setPlanTenant] = useState<Tenant | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [statusTenant, setStatusTenant] = useState<Tenant | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const loadTenants = useCallback(
    async (signal?: { cancelled: boolean }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_LIMIT),
        });
        if (debouncedSearch.trim()) {
          params.set("search", debouncedSearch.trim());
        }
        if (statusFilter !== "all") {
          params.set("isActive", statusFilter);
        }

        const res = await apiFetch<Tenant[]>(
          `/api/admin/tenants?${params.toString()}`
        );
        if (signal?.cancelled) return;
        setTenants(res.data);
        if (res.meta) setMeta(res.meta);
      } catch (err) {
        if (!signal?.cancelled) {
          setError(formatApiError(err));
        }
      } finally {
        if (!signal?.cancelled) {
          setLoading(false);
        }
      }
    },
    [page, debouncedSearch, statusFilter]
  );

  useEffect(() => {
    const signal = { cancelled: false };
    loadTenants(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadTenants]);

  useEffect(() => {
    apiFetch<Plan[]>("/api/admin/plans")
      .then((res) => setPlans(res.data))
      .catch(() => {
        // Plans will be retried or shown empty if failed
      });
  }, []);

  function handleEnterTenant(tenant: Tenant) {
    setActingTenant({ id: tenant.id, name: tenant.name, slug: tenant.slug });
    setNotice({
      variant: "success",
      message: `You are now acting inside ${tenant.name}. Projects and tasks are read-only for the platform Super Admin.`,
    });
    router.push("/projects");
  }

  async function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingTenant) return;
    const trimmed = editName.trim();
    if (!trimmed || trimmed.length > 80) {
      setEditError("Name must be between 1 and 80 characters.");
      return;
    }

    setEditLoading(true);
    setEditError(null);
    try {
      const res = await apiFetch<Omit<Tenant, "userCount">>(
        `/api/admin/tenants/${editingTenant.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ name: trimmed }),
        }
      );
      setTenants((prev) =>
        prev.map((t) =>
          t.id === editingTenant.id ? { ...t, name: res.data.name } : t
        )
      );
      window.dispatchEvent(new Event("tenants-updated"));
      setNotice({ variant: "success", message: `Renamed tenant to "${res.data.name}".` });
      setEditingTenant(null);
    } catch (err) {
      setEditError(formatApiError(err));
    } finally {
      setEditLoading(false);
    }
  }

  async function handlePlanSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!planTenant) return;
    if (selectedPlanId === planTenant.plan.id) {
      setPlanTenant(null);
      return;
    }

    setPlanLoading(true);
    setPlanError(null);
    try {
      const res = await apiFetch<Omit<Tenant, "userCount">>(
        `/api/admin/tenants/${planTenant.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ planId: selectedPlanId }),
        }
      );
      setTenants((prev) =>
        prev.map((t) =>
          t.id === planTenant.id ? { ...t, plan: res.data.plan } : t
        )
      );
      // Refresh acting tenant features in AuthProvider if this tenant is currently active.
      if (actingTenant?.id === planTenant.id) {
        setActingTenant({
          id: planTenant.id,
          name: planTenant.name,
          slug: planTenant.slug,
        });
      }
      setNotice({
        variant: "success",
        message: `${planTenant.name} moved to ${res.data.plan.name}.`,
      });
      setPlanTenant(null);
    } catch (err) {
      setPlanError(formatApiError(err));
    } finally {
      setPlanLoading(false);
    }
  }

  async function handleToggleStatus() {
    if (!statusTenant) return;
    const nextActive = !statusTenant.isActive;
    setStatusLoading(true);
    setStatusError(null);

    try {
      const res = await apiFetch<Omit<Tenant, "userCount">>(
        `/api/admin/tenants/${statusTenant.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ isActive: nextActive }),
        }
      );
      setTenants((prev) =>
        prev.map((t) =>
          t.id === statusTenant.id ? { ...t, isActive: res.data.isActive } : t
        )
      );
      if (!nextActive && actingTenant?.id === statusTenant.id) {
        setActingTenant(null);
      }
      window.dispatchEvent(new Event("tenants-updated"));
      setNotice({
        variant: "success",
        message: `${statusTenant.name} is now ${nextActive ? "active" : "inactive"}.`,
      });
      setStatusTenant(null);
    } catch (err) {
      setStatusError(formatApiError(err));
    } finally {
      setStatusLoading(false);
    }
  }

  return (
    <PageGuard allowedRoles={["SUPER_ADMIN"]}>
      <PageHeader
        title="Tenants"
        description="Organizations using the platform. Each tenant's data is fully isolated."
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            New tenant
          </button>
        }
      />

      {notice && (
        <Notice
          variant={notice.variant}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1 sm:max-w-xs">
          <label htmlFor="tenant-search" className="sr-only">
            Search tenants
          </label>
          <input
            id="tenant-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name or slug..."
            className="block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="tenant-status-filter" className="text-xs text-gray-600">
            Status:
          </label>
          <select
            id="tenant-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "true" | "false");
              setPage(1);
            }}
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => loadTenants()} />
      ) : tenants.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
          No tenants match your filters. Click &ldquo;New tenant&rdquo; to
          create one.
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Tenant
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Plan
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Users
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Created
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tenants.map((tenant) => {
                  const isCurrent = actingTenant?.id === tenant.id;
                  return (
                    <tr key={tenant.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-gray-900">
                            {tenant.name}
                          </span>
                          {isCurrent && <Badge variant="amber">Current</Badge>}
                        </div>
                        <p className="text-xs text-gray-400">{tenant.slug}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="gray">{tenant.plan.name}</Badge>
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {tenant.userCount}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={tenant.isActive ? "green" : "gray"}>
                          {tenant.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {formatDate(tenant.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {/* Intentionally NO delete button: deleting a tenant would cascade-delete all its data, so soft deactivation is the safe default. */}
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={!tenant.isActive}
                            title={
                              tenant.isActive
                                ? "Act inside this tenant"
                                : "Inactive tenants cannot be entered"
                            }
                            onClick={() => handleEnterTenant(tenant)}
                            className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Enter tenant
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPlanTenant(tenant);
                              setSelectedPlanId(tenant.plan.id);
                              setPlanError(null);
                            }}
                            className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Change plan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTenant(tenant);
                              setEditName(tenant.name);
                              setEditError(null);
                            }}
                            className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusTenant(tenant);
                              setStatusError(null);
                            }}
                            className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            {tenant.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked cards */}
          <div className="space-y-3 md:hidden">
            {tenants.map((tenant) => {
              const isCurrent = actingTenant?.id === tenant.id;
              return (
                <div
                  key={tenant.id}
                  className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-gray-900">
                          {tenant.name}
                        </h3>
                        {isCurrent && <Badge variant="amber">Current</Badge>}
                      </div>
                      <p className="text-xs text-gray-400">{tenant.slug}</p>
                    </div>
                    <Badge variant={tenant.isActive ? "green" : "gray"}>
                      {tenant.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-600">
                    <span>Plan: {tenant.plan.name}</span>
                    <span>Users: {tenant.userCount}</span>
                    <span>Created: {formatDate(tenant.createdAt)}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                    <button
                      type="button"
                      disabled={!tenant.isActive}
                      title={
                        tenant.isActive
                          ? "Act inside this tenant"
                          : "Inactive tenants cannot be entered"
                      }
                      onClick={() => handleEnterTenant(tenant)}
                      className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Enter tenant
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlanTenant(tenant);
                        setSelectedPlanId(tenant.plan.id);
                        setPlanError(null);
                      }}
                      className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700"
                    >
                      Change plan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTenant(tenant);
                        setEditName(tenant.name);
                        setEditError(null);
                      }}
                      className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusTenant(tenant);
                        setStatusError(null);
                      }}
                      className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700"
                    >
                      {tenant.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <Pagination
            page={meta.page}
            limit={meta.limit}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}

      <CreateTenantModal
        open={createOpen}
        plans={plans}
        onClose={() => setCreateOpen(false)}
        onCreated={(created, adminEmail) => {
          setCreateOpen(false);
          loadTenants();
          window.dispatchEvent(new Event("tenants-updated"));
          setNotice({
            variant: "success",
            message: adminEmail
              ? `Tenant created. Log in with slug "${created.slug}" and email "${adminEmail}".`
              : `Tenant "${created.name}" created.`,
          });
        }}
      />

      <Modal
        open={Boolean(editingTenant)}
        title="Edit tenant"
        onClose={() => setEditingTenant(null)}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="edit-tenant-name"
              className="block text-sm font-medium text-gray-700"
            >
              Organization name
            </label>
            <input
              id="edit-tenant-name"
              type="text"
              required
              maxLength={80}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          {editError && (
            <p role="alert" className="text-xs text-red-700">
              {editError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={editLoading}
              onClick={() => setEditingTenant(null)}
              className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editLoading}
              className="flex items-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {editLoading && <Spinner size="sm" />}
              Save
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(planTenant)}
        title="Change plan"
        onClose={() => setPlanTenant(null)}
      >
        <form onSubmit={handlePlanSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="change-plan-select"
              className="block text-sm font-medium text-gray-700"
            >
              Plan for {planTenant?.name}
            </label>
            <select
              id="change-plan-select"
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatPrice(p.priceCents)})
                </option>
              ))}
            </select>
          </div>
          {planError && (
            <p role="alert" className="text-xs text-red-700">
              {planError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={planLoading}
              onClick={() => setPlanTenant(null)}
              className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={planLoading}
              className="flex items-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {planLoading && <Spinner size="sm" />}
              Update plan
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTenant)}
        title={statusTenant?.isActive ? "Deactivate tenant" : "Activate tenant"}
        message={
          statusTenant?.isActive
            ? `Deactivate "${statusTenant.name}"? Its users will not be able to log in or use the API until it is reactivated. No data is deleted.`
            : `Activate "${statusTenant?.name}"? Its users will be able to log in and use the API again.`
        }
        confirmLabel={statusTenant?.isActive ? "Deactivate" : "Activate"}
        error={statusError}
        loading={statusLoading}
        onConfirm={handleToggleStatus}
        onCancel={() => {
          setStatusTenant(null);
          setStatusError(null);
        }}
      />
    </PageGuard>
  );
}
