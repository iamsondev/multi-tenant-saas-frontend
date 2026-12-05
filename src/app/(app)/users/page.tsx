"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/Badge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorMessage } from "@/components/ErrorMessage";
import { Modal } from "@/components/Modal";
import { Notice } from "@/components/Notice";
import { PageGuard } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { Spinner } from "@/components/Spinner";
import { Toggle } from "@/components/Toggle";
import { useAuth } from "@/context/AuthProvider";
import { ApiError, apiFetch } from "@/lib/api";
import type { AppUser, PaginationMeta, Role } from "@/lib/types";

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

interface UserFormModalProps {
  open: boolean;
  editingUser: AppUser | null;
  currentUserId: string | undefined;
  onClose: () => void;
  onSaved: (user: AppUser, isEdit: boolean) => void;
}

function UserFormModal({
  open,
  editingUser,
  currentUserId,
  onClose,
  onSaved,
}: UserFormModalProps) {
  const isEdit = Boolean(editingUser);
  const isSelf = Boolean(editingUser && editingUser.id === currentUserId);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"TENANT_ADMIN" | "TENANT_USER">("TENANT_USER");
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPassword("");
      setShowPassword(false);
      return;
    }
    setError(null);
    setPassword("");
    setShowPassword(false);
    if (editingUser) {
      setName(editingUser.name);
      setEmail(editingUser.email);
      setRole(
        editingUser.role === "TENANT_ADMIN" ? "TENANT_ADMIN" : "TENANT_USER"
      );
      setIsActive(editingUser.isActive);
    } else {
      setName("");
      setEmail("");
      setRole("TENANT_USER");
      setIsActive(true);
    }
  }, [open, editingUser]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 80) {
      setError("Name must be between 1 and 80 characters.");
      return;
    }

    if (!isEdit) {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        setError("Please enter a valid email.");
        return;
      }
      if (password.length < 8 || password.length > 128) {
        setError("Password must be between 8 and 128 characters.");
        return;
      }
    } else if (password && (password.length < 8 || password.length > 128)) {
      setError("New password must be between 8 and 128 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingUser) {
        const patchBody: {
          name?: string;
          role?: "TENANT_ADMIN" | "TENANT_USER";
          isActive?: boolean;
          password?: string;
        } = {};

        if (trimmedName !== editingUser.name) patchBody.name = trimmedName;
        if (!isSelf && role !== editingUser.role) patchBody.role = role;
        if (!isSelf && isActive !== editingUser.isActive) {
          patchBody.isActive = isActive;
        }
        if (password) patchBody.password = password;

        if (Object.keys(patchBody).length === 0) {
          onClose();
          return;
        }

        const res = await apiFetch<AppUser>(`/api/users/${editingUser.id}`, {
          method: "PATCH",
          body: JSON.stringify(patchBody),
        });
        setPassword("");
        onSaved(res.data, true);
      } else {
        const res = await apiFetch<AppUser>("/api/users", {
          method: "POST",
          body: JSON.stringify({
            name: trimmedName,
            email: email.trim(),
            password,
            role,
          }),
        });
        setPassword("");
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
      title={isEdit ? "Edit user" : "New user"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="user-name"
            className="block text-sm font-medium text-gray-700"
          >
            Name
          </label>
          <input
            id="user-name"
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {!isEdit && (
          <div>
            <label
              htmlFor="user-email"
              className="block text-sm font-medium text-gray-700"
            >
              Email
            </label>
            <input
              id="user-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="user-password"
            className="block text-sm font-medium text-gray-700"
          >
            {isEdit ? "Reset password (optional)" : "Password"}
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="user-password"
              type={showPassword ? "text" : "password"}
              required={!isEdit}
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isEdit ? "Leave blank to keep current" : ""}
              className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="rounded-md border border-gray-300 bg-white px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="user-role"
            className="block text-sm font-medium text-gray-700"
          >
            Role
          </label>
          <select
            id="user-role"
            disabled={isSelf}
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "TENANT_ADMIN" | "TENANT_USER")
            }
            className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
          >
            <option value="TENANT_USER">TENANT_USER</option>
            <option value="TENANT_ADMIN">TENANT_ADMIN</option>
          </select>
        </div>

        {isEdit && (
          <div className="flex items-center justify-between rounded-md border border-gray-200 px-3 py-2">
            <span className="text-sm font-medium text-gray-700">Active</span>
            <Toggle
              checked={isActive}
              disabled={isSelf}
              label="User active status"
              onChange={setIsActive}
            />
          </div>
        )}

        {isSelf && (
          <p className="text-xs text-gray-500">
            You cannot change your own role or active status.
          </p>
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
            {isEdit ? "Save changes" : "Create user"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { me, actingTenant } = useAuth();

  const [users, setUsers] = useState<AppUser[]>([]);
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
  const [roleFilter, setRoleFilter] = useState<"" | Role>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "true" | "false">(
    "all"
  );
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);

  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteConflict, setDeleteConflict] = useState(false);

  const loadUsers = useCallback(
    async (signal?: { cancelled: boolean }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_LIMIT),
        });
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (roleFilter) params.set("role", roleFilter);
        if (statusFilter !== "all") params.set("isActive", statusFilter);

        const res = await apiFetch<AppUser[]>(`/api/users?${params.toString()}`);
        if (signal?.cancelled) return;
        setUsers(res.data);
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
    [page, debouncedSearch, roleFilter, statusFilter, actingTenant?.id]
  );

  useEffect(() => {
    const signal = { cancelled: false };
    loadUsers(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadUsers]);

  function handleSaved(saved: AppUser, isEdit: boolean) {
    setFormOpen(false);
    setEditingUser(null);
    setNotice({
      variant: "success",
      message: isEdit
        ? `Updated user "${saved.name}".`
        : `Created user "${saved.name}".`,
    });
    loadUsers();
  }

  async function handleConfirmDelete() {
    if (!deletingUser) return;
    setDeleteLoading(true);
    setDeleteError(null);
    setDeleteConflict(false);

    try {
      await apiFetch<{ deleted: boolean }>(`/api/users/${deletingUser.id}`, {
        method: "DELETE",
      });
      setNotice({
        variant: "success",
        message: `Deleted user "${deletingUser.name}".`,
      });
      const wasLastOnPage = users.length === 1 && page > 1;
      setDeletingUser(null);
      if (wasLastOnPage) {
        setPage((p) => p - 1);
      } else {
        loadUsers();
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "CONFLICT") {
        setDeleteConflict(true);
      }
      setDeleteError(formatApiError(err));
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleDeactivateInstead() {
    if (!deletingUser) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await apiFetch<AppUser>(`/api/users/${deletingUser.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: false }),
      });
      setNotice({
        variant: "success",
        message: `Deactivated "${deletingUser.name}".`,
      });
      setDeletingUser(null);
      setDeleteConflict(false);
      loadUsers();
    } catch (err) {
      setDeleteError(formatApiError(err));
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <PageGuard allowedRoles={["TENANT_ADMIN", "SUPER_ADMIN"]} tenantScoped>
      <PageHeader
        title="Users"
        description="People who can sign in to this organization."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingUser(null);
              setFormOpen(true);
            }}
            className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            New user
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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-[200px] flex-1 sm:max-w-xs">
          <label htmlFor="user-search" className="sr-only">
            Search users
          </label>
          <input
            id="user-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name or email..."
            className="block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div>
          <label htmlFor="user-role-filter" className="sr-only">
            Filter by role
          </label>
          <select
            id="user-role-filter"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as "" | Role);
              setPage(1);
            }}
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">All roles</option>
            <option value="TENANT_ADMIN">TENANT_ADMIN</option>
            <option value="TENANT_USER">TENANT_USER</option>
          </select>
        </div>

        <div>
          <label htmlFor="user-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="user-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "true" | "false");
              setPage(1);
            }}
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All statuses</option>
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
        <ErrorMessage message={error} onRetry={() => loadUsers()} />
      ) : users.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
          No users match the current filters.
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
                    Email
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Role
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
                {users.map((user) => {
                  const isSelf = user.id === me?.user.id;
                  return (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {user.name}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{user.email}</td>
                      <td className="px-4 py-3">
                        <Badge variant="gray">{user.role}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={user.isActive ? "green" : "gray"}>
                          {user.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {formatDate(user.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(user);
                              setFormOpen(true);
                            }}
                            className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Edit
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteConflict(false);
                                setDeletingUser(user);
                              }}
                              className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {users.map((user) => {
              const isSelf = user.id === me?.user.id;
              return (
                <div
                  key={user.id}
                  className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-medium text-gray-900">{user.name}</h3>
                      <p className="text-xs text-gray-500">{user.email}</p>
                    </div>
                    <Badge variant={user.isActive ? "green" : "gray"}>
                      {user.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                    <Badge variant="gray">{user.role}</Badge>
                    <span>Created: {formatDate(user.createdAt)}</span>
                  </div>
                  <div className="mt-3 flex gap-2 border-t border-gray-100 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUser(user);
                        setFormOpen(true);
                      }}
                      className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700"
                    >
                      Edit
                    </button>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteConflict(false);
                          setDeletingUser(user);
                        }}
                        className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700"
                      >
                        Delete
                      </button>
                    )}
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

      <UserFormModal
        open={formOpen}
        editingUser={editingUser}
        currentUserId={me?.user.id}
        onClose={() => {
          setFormOpen(false);
          setEditingUser(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deletingUser)}
        title="Delete user"
        message={
          deletingUser
            ? `Are you sure you want to delete "${deletingUser.name}" (${deletingUser.email})?`
            : ""
        }
        hint={
          deleteConflict
            ? "You can deactivate this user instead so they can no longer sign in while keeping their project history."
            : undefined
        }
        error={deleteError}
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeletingUser(null);
          setDeleteError(null);
          setDeleteConflict(false);
        }}
      />

      {deletingUser && deleteConflict && (
        <div className="fixed bottom-4 right-4 z-[60]">
          <button
            type="button"
            disabled={deleteLoading}
            onClick={handleDeactivateInstead}
            className="rounded-md bg-amber-600 px-3.5 py-2 text-sm font-medium text-white shadow-lg hover:bg-amber-700 disabled:opacity-60"
          >
            Deactivate instead
          </button>
        </div>
      )}
    </PageGuard>
  );
}
