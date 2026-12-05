"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Modal } from "@/components/Modal";
import { Notice } from "@/components/Notice";
import { PageGuard } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { Spinner } from "@/components/Spinner";
import { Toggle } from "@/components/Toggle";
import { ApiError, apiFetch } from "@/lib/api";
import type { Feature, Plan } from "@/lib/types";

interface ValidationDetail {
  path?: string | (string | number)[];
  message?: string;
}

function formatPrice(priceCents: number): string {
  if (priceCents === 0) return "Free";
  return `$${(priceCents / 100).toFixed(2)}`;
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

interface PlanCardProps {
  plan: Plan;
  togglingKey: string | null;
  onToggleFeature: (plan: Plan, featureKey: string, featureName: string, nextEnabled: boolean) => void;
  onEdit: (plan: Plan) => void;
  onDelete: (plan: Plan) => void;
}

function PlanCard({
  plan,
  togglingKey,
  onToggleFeature,
  onEdit,
  onDelete,
}: PlanCardProps) {
  return (
    <article className="flex flex-col justify-between rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{plan.name}</h2>
            <p className="mt-0.5 text-sm text-gray-500">
              {plan.tenantCount} {plan.tenantCount === 1 ? "tenant" : "tenants"}
            </p>
          </div>
          <span className="rounded-md bg-gray-100 px-2.5 py-1 text-sm font-semibold text-gray-900">
            {formatPrice(plan.priceCents)}
          </span>
        </div>

        <ul className="mt-4 divide-y divide-gray-100">
          {plan.features.map((feature) => {
            const toggleId = `${plan.id}:${feature.key}`;
            return (
              <li
                key={feature.key}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div>
                  <p className="text-sm font-medium text-gray-800">
                    {feature.name}
                  </p>
                  <p className="text-xs text-gray-400">{feature.key}</p>
                </div>
                <Toggle
                  checked={feature.enabled}
                  loading={togglingKey === toggleId}
                  label={`${feature.name} for ${plan.name}`}
                  onChange={(next) =>
                    onToggleFeature(plan, feature.key, feature.name, next)
                  }
                />
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-5 flex justify-end gap-2 border-t border-gray-100 pt-4">
        <button
          type="button"
          onClick={() => onEdit(plan)}
          className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(plan)}
          className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500"
        >
          Delete
        </button>
      </div>
    </article>
  );
}

interface PlanFormModalProps {
  open: boolean;
  editingPlan: Plan | null;
  allFeatures: Feature[];
  onClose: () => void;
  onSaved: (plan: Plan, isEdit: boolean) => void;
}

function PlanFormModal({
  open,
  editingPlan,
  allFeatures,
  onClose,
  onSaved,
}: PlanFormModalProps) {
  const isEdit = Boolean(editingPlan);

  const [name, setName] = useState("");
  const [priceDollars, setPriceDollars] = useState("0");
  const [featureMap, setFeatureMap] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingPlan) {
      setName(editingPlan.name);
      setPriceDollars((editingPlan.priceCents / 100).toFixed(2));
    } else {
      setName("");
      setPriceDollars("0");
      const defaults: Record<string, boolean> = {};
      allFeatures.forEach((f) => {
        defaults[f.key] = false;
      });
      setFeatureMap(defaults);
    }
  }, [open, editingPlan, allFeatures]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 60) {
      setError("Plan name must be between 1 and 60 characters.");
      return;
    }

    const parsedPrice = Number(priceDollars);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError("Price must be a valid number of 0 or more.");
      return;
    }

    // Convert dollars to integer cents by rounding to avoid floating-point drift.
    const priceCents = Math.round(parsedPrice * 100);

    setSubmitting(true);
    try {
      if (editingPlan) {
        const patchBody: { name?: string; priceCents?: number } = {};
        if (trimmedName !== editingPlan.name) patchBody.name = trimmedName;
        if (priceCents !== editingPlan.priceCents) patchBody.priceCents = priceCents;

        if (Object.keys(patchBody).length === 0) {
          onClose();
          return;
        }

        const res = await apiFetch<Plan>(`/api/admin/plans/${editingPlan.id}`, {
          method: "PATCH",
          body: JSON.stringify(patchBody),
        });
        onSaved(res.data, true);
      } else {
        const featuresPayload = allFeatures.map((f) => ({
          featureKey: f.key,
          enabled: Boolean(featureMap[f.key]),
        }));

        const res = await apiFetch<Plan>("/api/admin/plans", {
          method: "POST",
          body: JSON.stringify({
            name: trimmedName,
            priceCents,
            features: featuresPayload,
          }),
        });
        onSaved(res.data, false);
      }
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={isEdit ? "Edit plan" : "New plan"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="plan-name"
            className="block text-sm font-medium text-gray-700"
          >
            Plan name
          </label>
          <input
            id="plan-name"
            type="text"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="e.g. Enterprise"
          />
        </div>

        <div>
          <label
            htmlFor="plan-price"
            className="block text-sm font-medium text-gray-700"
          >
            Price (USD)
          </label>
          <input
            id="plan-price"
            type="number"
            min="0"
            step="0.01"
            required
            value={priceDollars}
            onChange={(e) => setPriceDollars(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {!isEdit && allFeatures.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">
              Initial features
            </p>
            <div className="divide-y divide-gray-100 rounded-md border border-gray-200 px-3">
              {allFeatures.map((feature) => (
                <div
                  key={feature.key}
                  className="flex items-center justify-between py-2"
                >
                  <div>
                    <p className="text-sm text-gray-800">{feature.name}</p>
                    <p className="text-xs text-gray-400">{feature.key}</p>
                  </div>
                  <Toggle
                    checked={Boolean(featureMap[feature.key])}
                    label={feature.name}
                    onChange={(next) =>
                      setFeatureMap((prev) => ({
                        ...prev,
                        [feature.key]: next,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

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
            className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Spinner size="sm" />}
            {isEdit ? "Save changes" : "Create plan"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [allFeatures, setAllFeatures] = useState<Feature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  const [deletingPlan, setDeletingPlan] = useState<Plan | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plansRes, featuresRes] = await Promise.all([
        apiFetch<Plan[]>("/api/admin/plans"),
        apiFetch<Feature[]>("/api/admin/features"),
      ]);
      setPlans(plansRes.data);
      setAllFeatures(featuresRes.data);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleToggleFeature(
    plan: Plan,
    featureKey: string,
    featureName: string,
    nextEnabled: boolean
  ) {
    const key = `${plan.id}:${featureKey}`;
    setTogglingKey(key);

    try {
      const res = await apiFetch<Plan>(`/api/admin/plans/${plan.id}/features`, {
        method: "PUT",
        body: JSON.stringify([{ featureKey, enabled: nextEnabled }]),
      });

      setPlans((prev) =>
        prev.map((p) => (p.id === plan.id ? res.data : p))
      );
      setNotice({
        variant: "success",
        message: `${featureName} is now ${nextEnabled ? "ON" : "OFF"} for the ${plan.name} plan.`,
      });
    } catch (err) {
      setNotice({
        variant: "error",
        message: formatApiError(err),
      });
    } finally {
      setTogglingKey(null);
    }
  }

  function handleSaved(savedPlan: Plan, isEdit: boolean) {
    setFormOpen(false);
    setEditingPlan(null);
    setPlans((prev) => {
      const updated = isEdit
        ? prev.map((p) => (p.id === savedPlan.id ? savedPlan : p))
        : [...prev, savedPlan];
      return [...updated].sort((a, b) => a.priceCents - b.priceCents);
    });
    setNotice({
      variant: "success",
      message: isEdit
        ? `Updated "${savedPlan.name}" plan.`
        : `Created "${savedPlan.name}" plan.`,
    });
  }

  async function handleConfirmDelete() {
    if (!deletingPlan) return;
    setDeleteLoading(true);
    setDeleteError(null);

    try {
      await apiFetch<{ deleted: boolean }>(
        `/api/admin/plans/${deletingPlan.id}`,
        { method: "DELETE" }
      );
      setPlans((prev) => prev.filter((p) => p.id !== deletingPlan.id));
      setNotice({
        variant: "success",
        message: `Deleted "${deletingPlan.name}" plan.`,
      });
      setDeletingPlan(null);
    } catch (err) {
      setDeleteError(formatApiError(err));
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <PageGuard allowedRoles={["SUPER_ADMIN"]}>
      <PageHeader
        title="Subscription plans"
        description="Choose which features each plan includes. Changes apply to tenants immediately."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingPlan(null);
              setFormOpen(true);
            }}
            className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            New plan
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

      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <ErrorMessage message={error} onRetry={loadData} />
      ) : plans.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
          No subscription plans found. Click &ldquo;New plan&rdquo; to create one.
        </div>
      ) : (
        <>
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                togglingKey={togglingKey}
                onToggleFeature={handleToggleFeature}
                onEdit={(p) => {
                  setEditingPlan(p);
                  setFormOpen(true);
                }}
                onDelete={(p) => {
                  setDeleteError(null);
                  setDeletingPlan(p);
                }}
              />
            ))}
          </div>
          <p className="mt-4 text-xs text-gray-500">
            Tenants pick up feature changes on their next request (they may need
            to reload their page to see menu changes).
          </p>
        </>
      )}

      <PlanFormModal
        open={formOpen}
        editingPlan={editingPlan}
        allFeatures={allFeatures}
        onClose={() => {
          setFormOpen(false);
          setEditingPlan(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deletingPlan)}
        title="Delete plan"
        message={
          deletingPlan
            ? `Are you sure you want to delete the "${deletingPlan.name}" plan?`
            : ""
        }
        hint={
          deletingPlan && deletingPlan.tenantCount > 0
            ? `This plan currently has ${deletingPlan.tenantCount} tenant(s) and cannot be deleted until they move to another plan.`
            : undefined
        }
        error={deleteError}
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeletingPlan(null);
          setDeleteError(null);
        }}
      />
    </PageGuard>
  );
}
