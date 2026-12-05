import { FEATURES } from "./features";
import type { Role } from "./types";

export type NavSection = "Platform" | "Workspace";

export interface NavItem {
  label: string;
  href: string;
  requiredFeature?: string;
  allowedRoles?: Role[];
  tenantScoped: boolean;
  section?: NavSection;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    tenantScoped: false,
  },
  {
    label: "Projects",
    href: "/projects",
    requiredFeature: FEATURES.PROJECTS,
    tenantScoped: true,
    section: "Workspace",
  },
  {
    label: "Tasks",
    href: "/tasks",
    requiredFeature: FEATURES.TASKS,
    tenantScoped: true,
    section: "Workspace",
  },
  {
    label: "Analytics",
    href: "/analytics",
    requiredFeature: FEATURES.ANALYTICS,
    tenantScoped: true,
    section: "Workspace",
  },
  {
    label: "Users",
    href: "/users",
    allowedRoles: ["TENANT_ADMIN", "SUPER_ADMIN"],
    tenantScoped: true,
    section: "Workspace",
  },
  {
    label: "Plans",
    href: "/admin/plans",
    allowedRoles: ["SUPER_ADMIN"],
    tenantScoped: false,
    section: "Platform",
  },
  {
    label: "Tenants",
    href: "/admin/tenants",
    allowedRoles: ["SUPER_ADMIN"],
    tenantScoped: false,
    section: "Platform",
  },
];

/**
 * Filters navigation items for the current user.
 * - Hides items whose required feature is missing from effectiveFeatures.
 * - Hides role-restricted items.
 * - For SUPER_ADMIN, platform items always show; tenant-scoped items show only
 *   when a tenant context (actingTenant) is selected.
 */
export function getVisibleNav(
  role: Role | null,
  features: string[],
  hasTenantContext: boolean
): NavItem[] {
  if (!role) return [];

  return NAV_ITEMS.filter((item) => {
    if (item.allowedRoles && !item.allowedRoles.includes(role)) {
      return false;
    }

    if (role === "SUPER_ADMIN" && item.tenantScoped && !hasTenantContext) {
      return false;
    }

    if (item.requiredFeature && !features.includes(item.requiredFeature)) {
      return false;
    }

    return true;
  });
}
