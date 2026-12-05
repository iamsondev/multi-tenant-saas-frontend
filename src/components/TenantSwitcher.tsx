"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthProvider";
import { apiFetch } from "@/lib/api";
import type { Tenant } from "@/lib/types";

const TENANT_SCOPED_PREFIXES = ["/projects", "/tasks", "/analytics", "/users"];

export function TenantSwitcher() {
  const { actingTenant, setActingTenant } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadTenants() {
      try {
        const res = await apiFetch<Tenant[]>("/api/admin/tenants?limit=100");
        if (!cancelled) {
          setTenants(res.data);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError("Failed to load tenants");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadTenants();

    function handleRefresh() {
      loadTenants();
    }

    window.addEventListener("tenants-updated", handleRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener("tenants-updated", handleRefresh);
    };
  }, []);

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const selectedId = e.target.value;
    if (!selectedId) {
      setActingTenant(null);
      return;
    }

    const found = tenants.find((t) => t.id === selectedId);
    if (!found) return;

    setActingTenant({ id: found.id, name: found.name, slug: found.slug });

    const isOnTenantPage = TENANT_SCOPED_PREFIXES.some((prefix) =>
      pathname.startsWith(prefix)
    );
    if (!isOnTenantPage) {
      router.push("/projects");
    }
  }

  if (error) {
    return <span className="text-xs text-red-600">{error}</span>;
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="tenant-switcher" className="sr-only">
        Switch tenant
      </label>
      <select
        id="tenant-switcher"
        value={actingTenant?.id ?? ""}
        onChange={handleChange}
        disabled={loading}
        className="max-w-[200px] rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60 sm:text-sm"
      >
        <option value="">
          {loading ? "Loading tenants..." : "No tenant (platform view)"}
        </option>
        {tenants.map((tenant) => (
          <option key={tenant.id} value={tenant.id}>
            {tenant.name}
            {tenant.isActive ? "" : " (inactive)"}
          </option>
        ))}
      </select>
    </div>
  );
}
