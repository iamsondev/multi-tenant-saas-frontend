"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthProvider";
import { hasFeature } from "@/lib/features";
import type { Role } from "@/lib/types";
import { Spinner } from "./Spinner";

interface PageGuardProps {
  children: React.ReactNode;
  requiredFeature?: string;
  allowedRoles?: Role[];
  tenantScoped?: boolean;
}

/**
 * Guards a page by auth, role, tenant context, and plan feature.
 * Note: This is UX only; the back-end enforces all access and feature rules.
 */
export function PageGuard({
  children,
  requiredFeature,
  allowedRoles,
  tenantScoped = false,
}: PageGuardProps) {
  const { me, loading, role, isSuperAdmin, actingTenant, effectiveFeatures } =
    useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !me) {
      router.replace("/login");
    }
  }, [loading, me, router]);

  if (loading || !me) {
    return (
      <div className="flex min-h-[240px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <h2 className="text-base font-semibold text-red-900">
          You do not have access to this page
        </h2>
        <p className="mt-1">
          Your current role ({role}) does not have permission to view this section.
        </p>
      </div>
    );
  }

  if (tenantScoped && isSuperAdmin && !actingTenant) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <h2 className="text-base font-semibold">Select a tenant first</h2>
        <p className="mt-1 text-amber-800">
          As Super Admin, choose a tenant from the header switcher or the Tenants
          page to view tenant-scoped data.
        </p>
        <Link
          href="/admin/tenants"
          className="mt-4 inline-block rounded-md bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
        >
          Go to Tenants
        </Link>
      </div>
    );
  }

  if (requiredFeature && !hasFeature(effectiveFeatures, requiredFeature)) {
    const planName = me.plan?.name ?? "current";
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-700 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900">
          This feature is not included in your subscription plan
        </h2>
        <p className="mt-1">
          The <span className="font-medium">{requiredFeature}</span> feature is
          not enabled on the <span className="font-medium">{planName}</span>{" "}
          plan.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
