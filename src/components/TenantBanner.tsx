"use client";

import React from "react";
import { useAuth } from "@/context/AuthProvider";

export function TenantBanner() {
  const { isSuperAdmin, actingTenant, setActingTenant } = useAuth();

  if (!isSuperAdmin || !actingTenant) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-6 sm:text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>
          Acting inside tenant:{" "}
          <strong className="font-semibold">
            {actingTenant.name} ({actingTenant.slug})
          </strong>
        </span>
        <span className="text-amber-700">
          Read-only for projects and tasks
        </span>
      </div>
      <button
        type="button"
        onClick={() => setActingTenant(null)}
        className="rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
      >
        Exit tenant
      </button>
    </div>
  );
}
