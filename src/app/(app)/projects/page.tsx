"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Modal } from "@/components/Modal";
import { Notice } from "@/components/Notice";
import { PageGuard } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/context/AuthProvider";
import { ApiError, apiFetch, downloadFile } from "@/lib/api";
import { FEATURES, hasFeature } from "@/lib/features";
import type { PaginationMeta, Project } from "@/lib/types";

const PAGE_LIMIT = 10;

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

interface ProjectFormModalProps {
  open: boolean;
  editingProject: Project | null;
  onClose: () => void;
  onSaved: (project: Project, isEdit: boolean) => void;
}

function ProjectFormModal({
  open,
  editingProject,
  onClose,
  onSaved,
}: ProjectFormModalProps) {
  const isEdit = Boolean(editingProject);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description ?? "");
    } else {
      setName("");
      setDescription("");
    }
  }, [open, editingProject]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    if (!trimmedName || trimmedName.length > 120) {
      setError("Project name must be between 1 and 120 characters.");
      return;
    }
    if (trimmedDesc.length > 2000) {
      setError("Description cannot exceed 2000 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingProject) {
        const patchBody: { name?: string; description?: string | null } = {};
        if (trimmedName !== editingProject.name) {
          patchBody.name = trimmedName;
        }
        const prevDesc = editingProject.description ?? "";
        if (trimmedDesc !== prevDesc) {
          patchBody.description = trimmedDesc === "" ? null : trimmedDesc;
        }

        if (Object.keys(patchBody).length === 0) {
          onClose();
          return;
        }

        const res = await apiFetch<Project>(
          `/api/projects/${editingProject.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(patchBody),
          }
        );
        onSaved(res.data, true);
      } else {
        const body: { name: string; description?: string } = {
          name: trimmedName,
        };
        if (trimmedDesc) {
          body.description = trimmedDesc;
        }
        const res = await apiFetch<Project>("/api/projects", {
          method: "POST",
          body: JSON.stringify(body),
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
      title={isEdit ? "Edit project" : "New project"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="project-name"
            className="block text-sm font-medium text-gray-700"
          >
            Project name
          </label>
          <input
            id="project-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="e.g. Website Redesign"
          />
        </div>

        <div>
          <label
            htmlFor="project-description"
            className="block text-sm font-medium text-gray-700"
          >
            Description <span className="text-gray-400">(optional)</span>
          </label>
          <textarea
            id="project-description"
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="Brief overview of the project..."
          />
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
            {isEdit ? "Save changes" : "Create project"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function ProjectsPage() {
  const { me, isSuperAdmin, role, actingTenant, effectiveFeatures } = useAuth();
  const isReadOnly = isSuperAdmin;
  const canDelete = role === "TENANT_ADMIN";
  const canExport = hasFeature(effectiveFeatures, FEATURES.EXPORT);
  const [exporting, setExporting] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadProjects = useCallback(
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

        const res = await apiFetch<Project[]>(
          `/api/projects?${params.toString()}`
        );
        if (signal?.cancelled) return;
        setProjects(res.data);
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
    [page, debouncedSearch, actingTenant?.id]
  );

  useEffect(() => {
    const signal = { cancelled: false };
    loadProjects(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadProjects]);

  function handleSaved(saved: Project, isEdit: boolean) {
    setFormOpen(false);
    setEditingProject(null);
    setNotice({
      variant: "success",
      message: isEdit
        ? `Updated project "${saved.name}".`
        : `Created project "${saved.name}".`,
    });
    loadProjects();
  }

  async function handleConfirmDelete() {
    if (!deletingProject) return;
    setDeleteLoading(true);
    setDeleteError(null);

    try {
      await apiFetch<{ deleted: boolean }>(
        `/api/projects/${deletingProject.id}`,
        { method: "DELETE" }
      );
      setNotice({
        variant: "success",
        message: `Deleted project "${deletingProject.name}".`,
      });
      const wasLastOnPage = projects.length === 1 && page > 1;
      setDeletingProject(null);
      if (wasLastOnPage) {
        setPage((p) => p - 1);
      } else {
        loadProjects();
      }
    } catch (err) {
      setDeleteError(formatApiError(err));
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleExportCsv() {
    if (exporting) return;
    setExporting(true);
    const slug = actingTenant?.slug ?? me?.tenant?.slug ?? "export";
    try {
      await downloadFile("/api/projects/export", `projects-${slug}.csv`);
      setNotice({ variant: "success", message: "Projects exported to CSV." });
    } catch (err) {
      setNotice({ variant: "error", message: formatApiError(err) });
    } finally {
      setExporting(false);
    }
  }

  return (
    <PageGuard requiredFeature={FEATURES.PROJECTS} tenantScoped>
      <PageHeader
        title="Projects"
        description={
          isReadOnly
            ? "Read-only for the platform Super Admin."
            : "Manage your organization's projects."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canExport && (
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportCsv}
                className="flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting && <Spinner size="sm" />}
                Export CSV
              </button>
            )}
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setFormOpen(true);
                }}
                className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                New project
              </button>
            )}
          </div>
        }
      />

      {notice && (
        <Notice
          variant={notice.variant}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}

      <div className="mb-4 max-w-xs">
        <label htmlFor="project-search" className="sr-only">
          Search projects
        </label>
        <input
          id="project-search"
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search projects..."
          className="block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => loadProjects()} />
      ) : projects.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
          {debouncedSearch.trim()
            ? `No projects match "${debouncedSearch.trim()}".`
            : "No projects yet. Create your first project to get started."}
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Name
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Description
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Tasks
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Created
                  </th>
                  {!isReadOnly && (
                    <th scope="col" className="px-4 py-3 text-right">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {projects.map((project) => (
                  <tr key={project.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {project.name}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-gray-600">
                      {project.description || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/tasks?projectId=${project.id}`}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        {project.taskCount}{" "}
                        {project.taskCount === 1 ? "task" : "tasks"}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {formatDate(project.createdAt)}
                    </td>
                    {!isReadOnly && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProject(project);
                              setFormOpen(true);
                            }}
                            className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Edit
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingProject(project);
                              }}
                              className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {projects.map((project) => (
              <div
                key={project.id}
                className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
              >
                <h3 className="font-medium text-gray-900">{project.name}</h3>
                {project.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-gray-600">
                    {project.description}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                  <Link
                    href={`/tasks?projectId=${project.id}`}
                    className="font-medium text-blue-600 hover:underline"
                  >
                    {project.taskCount}{" "}
                    {project.taskCount === 1 ? "task" : "tasks"}
                  </Link>
                  <span>Created: {formatDate(project.createdAt)}</span>
                </div>
                {!isReadOnly && (
                  <div className="mt-3 flex gap-2 border-t border-gray-100 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProject(project);
                        setFormOpen(true);
                      }}
                      className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700"
                    >
                      Edit
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeletingProject(project);
                        }}
                        className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <Pagination
            page={meta.page}
            limit={meta.limit}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}

      <ProjectFormModal
        open={formOpen}
        editingProject={editingProject}
        onClose={() => {
          setFormOpen(false);
          setEditingProject(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deletingProject)}
        title="Delete project"
        message={
          deletingProject
            ? `Are you sure you want to delete "${deletingProject.name}"? All tasks in this project will be deleted too.`
            : ""
        }
        error={deleteError}
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeletingProject(null);
          setDeleteError(null);
        }}
      />
    </PageGuard>
  );
}
