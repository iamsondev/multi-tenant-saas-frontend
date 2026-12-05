"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Modal } from "@/components/Modal";
import { Notice } from "@/components/Notice";
import { PageGuard } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { Spinner } from "@/components/Spinner";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthProvider";
import { ApiError, apiFetch } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import type {
  AppUser,
  PaginationMeta,
  Project,
  Task,
  TaskStatus,
} from "@/lib/types";

const PAGE_LIMIT = 10;

interface ValidationDetail {
  path?: string | (string | number)[];
  message?: string;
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

interface TaskFormModalProps {
  open: boolean;
  editingTask: Task | null;
  projects: Project[];
  users: AppUser[];
  isAdminOrSuper: boolean;
  currentUserId: string | undefined;
  defaultProjectId: string;
  onClose: () => void;
  onSaved: (task: Task, isEdit: boolean) => void;
}

function TaskFormModal({
  open,
  editingTask,
  projects,
  users,
  isAdminOrSuper,
  currentUserId,
  defaultProjectId,
  onClose,
  onSaved,
}: TaskFormModalProps) {
  const isEdit = Boolean(editingTask);

  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<TaskStatus>("TODO");
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [assignToMe, setAssignToMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTask) {
      setProjectId(editingTask.projectId);
      setTitle(editingTask.title);
      setStatus(editingTask.status);
      setAssigneeId(editingTask.assigneeId ?? "");
      setAssignToMe(
        Boolean(currentUserId && editingTask.assigneeId === currentUserId)
      );
    } else {
      setProjectId(defaultProjectId || projects[0]?.id || "");
      setTitle("");
      setStatus("TODO");
      setAssigneeId("");
      setAssignToMe(false);
    }
  }, [open, editingTask, defaultProjectId, projects, currentUserId]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle || trimmedTitle.length > 200) {
      setError("Task title must be between 1 and 200 characters.");
      return;
    }

    const resolvedAssigneeId: string | null = isAdminOrSuper
      ? assigneeId || null
      : assignToMe && currentUserId
      ? currentUserId
      : null;

    setSubmitting(true);
    try {
      if (editingTask) {
        const patchBody: {
          title?: string;
          status?: TaskStatus;
          assigneeId?: string | null;
        } = {};

        if (trimmedTitle !== editingTask.title) {
          patchBody.title = trimmedTitle;
        }
        if (status !== editingTask.status) {
          patchBody.status = status;
        }
        if (resolvedAssigneeId !== editingTask.assigneeId) {
          patchBody.assigneeId = resolvedAssigneeId;
        }

        if (Object.keys(patchBody).length === 0) {
          onClose();
          return;
        }

        const res = await apiFetch<Task>(`/api/tasks/${editingTask.id}`, {
          method: "PATCH",
          body: JSON.stringify(patchBody),
        });
        onSaved(res.data, true);
      } else {
        if (!projectId) {
          setError("Please select a project.");
          setSubmitting(false);
          return;
        }

        const res = await apiFetch<Task>("/api/tasks", {
          method: "POST",
          body: JSON.stringify({
            projectId,
            title: trimmedTitle,
            status,
            assigneeId: resolvedAssigneeId,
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
      title={isEdit ? "Edit task" : "New task"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="task-project"
            className="block text-sm font-medium text-gray-700"
          >
            Project
          </label>
          {isEdit ? (
            <p className="mt-1 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
              {editingTask?.project.name}
            </p>
          ) : (
            <select
              id="task-project"
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label
            htmlFor="task-title"
            className="block text-sm font-medium text-gray-700"
          >
            Title
          </label>
          <input
            id="task-title"
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="e.g. Set up CI pipeline"
          />
        </div>

        <div>
          <label
            htmlFor="task-status"
            className="block text-sm font-medium text-gray-700"
          >
            Status
          </label>
          <select
            id="task-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
            className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DONE">Done</option>
          </select>
        </div>

        {isAdminOrSuper ? (
          <div>
            <label
              htmlFor="task-assignee"
              className="block text-sm font-medium text-gray-700"
            >
              Assignee
            </label>
            <select
              id="task-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={assignToMe}
              onChange={(e) => setAssignToMe(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            Assign to me
          </label>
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
            {isEdit ? "Save changes" : "Create task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TasksContent() {
  const { me, isSuperAdmin, role, actingTenant } = useAuth();
  const isReadOnly = isSuperAdmin;
  const isAdminOrSuper = role === "TENANT_ADMIN" || role === "SUPER_ADMIN";

  const router = useRouter();
  const searchParams = useSearchParams();
  const initialProjectId = searchParams.get("projectId") ?? "";

  const [tasks, setTasks] = useState<Task[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
  });
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsDisabled, setProjectsDisabled] = useState(false);
  const [users, setUsers] = useState<AppUser[]>([]);

  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [statusFilter, setStatusFilter] = useState<"" | TaskStatus>("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadTasks = useCallback(
    async (signal?: { cancelled: boolean }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_LIMIT),
        });
        if (projectFilter) params.set("projectId", projectFilter);
        if (statusFilter) params.set("status", statusFilter);
        if (assigneeFilter) params.set("assigneeId", assigneeFilter);

        const res = await apiFetch<Task[]>(`/api/tasks?${params.toString()}`);
        if (signal?.cancelled) return;
        setTasks(res.data);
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
    [page, projectFilter, statusFilter, assigneeFilter, actingTenant?.id]
  );

  useEffect(() => {
    const signal = { cancelled: false };
    loadTasks(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadTasks]);

  // Load projects for the filter and task creation form.
  useEffect(() => {
    let cancelled = false;
    setProjectsDisabled(false);

    apiFetch<Project[]>("/api/projects?limit=100")
      .then((res) => {
        if (!cancelled) setProjects(res.data);
      })
      .catch((err) => {
        if (!cancelled && err instanceof ApiError && err.code === "FEATURE_DISABLED") {
          setProjectsDisabled(true);
          setProjects([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [actingTenant?.id]);

  // Only TENANT_ADMIN and SUPER_ADMIN may call /api/users; TENANT_USER gets 403.
  useEffect(() => {
    if (!isAdminOrSuper) return;
    let cancelled = false;

    apiFetch<AppUser[]>("/api/users?limit=100&isActive=true")
      .then((res) => {
        if (!cancelled) setUsers(res.data);
      })
      .catch(() => {
        // Ignore; assignee filter will simply have no options
      });

    return () => {
      cancelled = true;
    };
  }, [isAdminOrSuper, actingTenant?.id]);

  function handleProjectFilterChange(nextProjectId: string) {
    setProjectFilter(nextProjectId);
    setPage(1);
    const params = new URLSearchParams(searchParams.toString());
    if (nextProjectId) {
      params.set("projectId", nextProjectId);
    } else {
      params.delete("projectId");
    }
    const qs = params.toString();
    router.replace(qs ? `/tasks?${qs}` : "/tasks");
  }

  async function handleInlineStatusChange(task: Task, nextStatus: TaskStatus) {
    if (isReadOnly || nextStatus === task.status) return;
    setUpdatingTaskId(task.id);

    try {
      const res = await apiFetch<Task>(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.data : t)));
      setNotice({
        variant: "success",
        message: `Updated "${task.title}" status.`,
      });
    } catch (err) {
      setNotice({
        variant: "error",
        message: formatApiError(err),
      });
      if (err instanceof ApiError && err.code === "NOT_FOUND") {
        loadTasks();
      }
    } finally {
      setUpdatingTaskId(null);
    }
  }

  function handleSaved(saved: Task, isEdit: boolean) {
    setFormOpen(false);
    setEditingTask(null);
    setNotice({
      variant: "success",
      message: isEdit
        ? `Updated task "${saved.title}".`
        : `Created task "${saved.title}".`,
    });
    loadTasks();
  }

  async function handleConfirmDelete() {
    if (!deletingTask) return;
    setDeleteLoading(true);
    setDeleteError(null);

    try {
      await apiFetch<{ deleted: boolean }>(`/api/tasks/${deletingTask.id}`, {
        method: "DELETE",
      });
      setNotice({
        variant: "success",
        message: `Deleted task "${deletingTask.title}".`,
      });
      const wasLastOnPage = tasks.length === 1 && page > 1;
      setDeletingTask(null);
      if (wasLastOnPage) {
        setPage((p) => p - 1);
      } else {
        loadTasks();
      }
    } catch (err) {
      setDeleteError(formatApiError(err));
      if (err instanceof ApiError && err.code === "NOT_FOUND") {
        loadTasks();
      }
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Tasks"
        description={
          isReadOnly
            ? "Read-only for the platform Super Admin."
            : "Track work items across your projects."
        }
        actions={
          !isReadOnly && (
            <button
              type="button"
              disabled={projectsDisabled || projects.length === 0}
              title={
                projectsDisabled
                  ? "Task creation requires the projects feature"
                  : projects.length === 0
                  ? "Create a project first"
                  : undefined
              }
              onClick={() => {
                setEditingTask(null);
                setFormOpen(true);
              }}
              className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              New task
            </button>
          )
        }
      />

      {projectsDisabled && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          The &ldquo;projects&rdquo; feature is not enabled on your plan, so
          project filtering and new task creation are unavailable.
        </div>
      )}

      {notice && (
        <Notice
          variant={notice.variant}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {!projectsDisabled && (
          <div>
            <label htmlFor="filter-project" className="sr-only">
              Filter by project
            </label>
            <select
              id="filter-project"
              value={projectFilter}
              onChange={(e) => handleProjectFilterChange(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="filter-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="filter-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "" | TaskStatus);
              setPage(1);
            }}
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">All statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DONE">Done</option>
          </select>
        </div>

        {isAdminOrSuper && (
          <div>
            <label htmlFor="filter-assignee" className="sr-only">
              Filter by assignee
            </label>
            <select
              id="filter-assignee"
              value={assigneeFilter}
              onChange={(e) => {
                setAssigneeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All assignees</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => loadTasks()} />
      ) : tasks.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
          No tasks match the current filters.
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Title
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Project
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Assignee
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
                {tasks.map((task) => {
                  const isUpdating = updatingTaskId === task.id;
                  return (
                    <tr key={task.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {task.title}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleProjectFilterChange(task.project.id)
                          }
                          className="text-blue-600 hover:underline"
                        >
                          {task.project.name}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={task.status} />
                          {!isReadOnly && (
                            <select
                              aria-label={`Change status for ${task.title}`}
                              disabled={isUpdating}
                              value={task.status}
                              onChange={(e) =>
                                handleInlineStatusChange(
                                  task,
                                  e.target.value as TaskStatus
                                )
                              }
                              className="rounded border border-gray-300 bg-white px-1.5 py-0.5 text-xs text-gray-700 disabled:opacity-60"
                            >
                              <option value="TODO">To Do</option>
                              <option value="IN_PROGRESS">In Progress</option>
                              <option value="DONE">Done</option>
                            </select>
                          )}
                          {isUpdating && <Spinner size="sm" />}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {task.assignee ? task.assignee.name : "Unassigned"}
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {formatDate(task.createdAt)}
                      </td>
                      {!isReadOnly && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTask(task);
                                setFormOpen(true);
                              }}
                              className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingTask(task);
                              }}
                              className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {tasks.map((task) => {
              const isUpdating = updatingTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-medium text-gray-900">{task.title}</h3>
                    <StatusBadge status={task.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-600">
                    <button
                      type="button"
                      onClick={() => handleProjectFilterChange(task.project.id)}
                      className="font-medium text-blue-600 hover:underline"
                    >
                      {task.project.name}
                    </button>
                    <span>
                      Assignee:{" "}
                      {task.assignee ? task.assignee.name : "Unassigned"}
                    </span>
                    <span>Created: {formatDate(task.createdAt)}</span>
                  </div>
                  {!isReadOnly && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Change status for ${task.title}`}
                          disabled={isUpdating}
                          value={task.status}
                          onChange={(e) =>
                            handleInlineStatusChange(
                              task,
                              e.target.value as TaskStatus
                            )
                          }
                          className="rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700"
                        >
                          <option value="TODO">To Do</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="DONE">Done</option>
                        </select>
                        {isUpdating && <Spinner size="sm" />}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(task);
                            setFormOpen(true);
                          }}
                          className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeletingTask(task);
                          }}
                          className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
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

      <TaskFormModal
        open={formOpen}
        editingTask={editingTask}
        projects={projects}
        users={users}
        isAdminOrSuper={isAdminOrSuper}
        currentUserId={me?.user.id}
        defaultProjectId={projectFilter}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deletingTask)}
        title="Delete task"
        message={
          deletingTask
            ? `Are you sure you want to delete "${deletingTask.title}"?`
            : ""
        }
        error={deleteError}
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeletingTask(null);
          setDeleteError(null);
        }}
      />
    </>
  );
}

export default function TasksPage() {
  return (
    <PageGuard requiredFeature={FEATURES.TASKS} tenantScoped>
      <Suspense
        fallback={
          <div className="flex min-h-[200px] items-center justify-center">
            <Spinner size="lg" />
          </div>
        }
      >
        <TasksContent />
      </Suspense>
    </PageGuard>
  );
}
