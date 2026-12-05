"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import { PageGuard } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/context/AuthProvider";
import { ApiError, apiFetch } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import type { Stats, TaskStatus } from "@/lib/types";

const STATUS_ROWS: {
  key: TaskStatus;
  label: string;
  barClass: string;
}[] = [
  { key: "TODO", label: "To Do", barClass: "bg-gray-500" },
  { key: "IN_PROGRESS", label: "In Progress", barClass: "bg-amber-500" },
  { key: "DONE", label: "Done", barClass: "bg-green-600" },
];

export default function AnalyticsPage() {
  const { actingTenant } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(
    async (signal?: { cancelled: boolean }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<Stats>("/api/projects/stats");
        if (!signal?.cancelled) {
          setStats(res.data);
        }
      } catch (err) {
        if (!signal?.cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load analytics."
          );
        }
      } finally {
        if (!signal?.cancelled) {
          setLoading(false);
        }
      }
    },
    [actingTenant?.id]
  );

  useEffect(() => {
    const signal = { cancelled: false };
    loadStats(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadStats]);

  return (
    <PageGuard requiredFeature={FEATURES.ANALYTICS} tenantScoped>
      <PageHeader
        title="Analytics"
        description="Project and task metrics for this organization."
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={() => loadStats()}
            className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          >
            Refresh
          </button>
        }
      />

      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => loadStats()} />
      ) : stats ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-gray-500">Total Projects</p>
              <p className="mt-2 text-3xl font-semibold text-gray-900">
                {stats.totalProjects}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-gray-500">Total Tasks</p>
              <p className="mt-2 text-3xl font-semibold text-gray-900">
                {stats.totalTasks}
              </p>
            </div>
          </div>

          <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-gray-900">
              Tasks by status
            </h2>

            {stats.totalTasks === 0 ? (
              <p className="mt-3 text-sm text-gray-500">
                No tasks yet. Create tasks to see the status breakdown.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {STATUS_ROWS.map((row) => {
                  const count = stats.tasksByStatus[row.key] ?? 0;
                  const pct = Math.round((count / stats.totalTasks) * 100);
                  return (
                    <div key={row.key}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="font-medium text-gray-700">
                          {row.label}
                        </span>
                        <span className="text-gray-600">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                        <div
                          className={`h-full rounded-full transition-all ${row.barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </PageGuard>
  );
}
