"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthProvider";
import { PageGuard } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { FEATURES, hasFeature } from "@/lib/features";

const ALL_FEATURE_KEYS = [
  FEATURES.PROJECTS,
  FEATURES.TASKS,
  FEATURES.ANALYTICS,
  FEATURES.EXPORT,
];

export default function DashboardPage() {
  const { me, isSuperAdmin, actingTenant, effectiveFeatures } = useAuth();

  const showFeaturesCard = !isSuperAdmin || Boolean(actingTenant);
  const tenantLabel = isSuperAdmin
    ? actingTenant
      ? `${actingTenant.name} (${actingTenant.slug})`
      : "Platform"
    : me?.tenant?.name ?? "None";

  return (
    <PageGuard>
      <PageHeader
        title="Dashboard"
        description="Overview of your current session and available features."
      />

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900">
            Welcome, {me?.user.name}
          </h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Email</dt>
              <dd className="font-medium text-gray-900">{me?.user.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Role</dt>
              <dd className="font-medium text-gray-900">{me?.user.role}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Tenant</dt>
              <dd className="font-medium text-gray-900">{tenantLabel}</dd>
            </div>
            {!isSuperAdmin && (
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Plan</dt>
                <dd className="font-medium text-gray-900">
                  {me?.plan?.name ?? "None"}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {showFeaturesCard ? (
          <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-gray-900">
              Plan Features
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {isSuperAdmin
                ? `Features enabled for ${actingTenant?.name}`
                : "Features included in your current subscription plan"}
            </p>
            <ul className="mt-4 space-y-2">
              {ALL_FEATURE_KEYS.map((key) => {
                const enabled = hasFeature(effectiveFeatures, key);
                return (
                  <li
                    key={key}
                    className="flex items-center justify-between rounded-md border border-gray-100 px-3 py-2 text-sm"
                  >
                    <span
                      className={
                        enabled
                          ? "font-medium capitalize text-gray-900"
                          : "capitalize text-gray-400"
                      }
                    >
                      {key}
                    </span>
                    {enabled ? (
                      <span className="rounded bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
                        Enabled
                      </span>
                    ) : (
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
                        Not in your plan
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-gray-900">
              Platform overview
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Manage subscription plans and feature toggles, or select a tenant
              to inspect its workspace.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/admin/plans"
                className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                Manage Plans
              </Link>
              <Link
                href="/admin/tenants"
                className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                Manage Tenants
              </Link>
            </div>
          </section>
        )}
      </div>
    </PageGuard>
  );
}
