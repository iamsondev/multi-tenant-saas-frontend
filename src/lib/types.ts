export type Role = "SUPER_ADMIN" | "TENANT_ADMIN" | "TENANT_USER";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiList<T> {
  success: true;
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details: unknown;
  };
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    tenantId: string | null;
  };
  tenant: {
    id: string;
    name: string;
    slug: string;
  } | null;
}

export interface Me {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  tenant: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
  } | null;
  plan: {
    id: string;
    name: string;
  } | null;
  features: string[];
}

export interface PlanFeature {
  key: string;
  name: string;
  enabled: boolean;
}

export interface Feature {
  id: string;
  key: string;
  name: string;
}

export interface Plan {
  id: string;
  name: string;
  priceCents: number;
  tenantCount: number;
  features: PlanFeature[];
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: string;
  plan: {
    id: string;
    name: string;
  };
  userCount: number;
}

export interface TenantDetail {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  plan: {
    id: string;
    name: string;
    enabledFeatures: string[];
  };
  userCount: number;
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface Project {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  taskCount: number;
}

export interface Task {
  id: string;
  tenantId: string;
  projectId: string;
  title: string;
  status: TaskStatus;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  project: {
    id: string;
    name: string;
  };
  assignee: {
    id: string;
    name: string;
  } | null;
}

export interface Stats {
  totalProjects: number;
  totalTasks: number;
  tasksByStatus: Record<TaskStatus, number>;
}
