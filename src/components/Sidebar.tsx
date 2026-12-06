"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthProvider";
import { getVisibleNav, type NavItem, type NavSection } from "@/lib/nav";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { me, role, isSuperAdmin, actingTenant, effectiveFeatures } = useAuth();

  const hasTenantContext = isSuperAdmin ? Boolean(actingTenant) : Boolean(me?.tenant);
  const visibleItems = getVisibleNav(role, effectiveFeatures, hasTenantContext);

  const topItems = visibleItems.filter((item) => !item.section);
  const sections: NavSection[] = ["Platform", "Workspace"];

  function renderLink(item: NavItem) {
    const isActive =
      pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onClose}
        className={`block rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
          isActive
            ? "bg-indigo-600 text-white shadow-sm"
            : "text-slate-300 hover:bg-slate-800 hover:text-white"
        }`}
      >
        {item.label}
      </Link>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-200">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
          <Link
            href="/dashboard"
            onClick={onClose}
            className="text-base font-semibold tracking-tight text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            Multi-Tenant SaaS
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 lg:hidden"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <nav aria-label="Main navigation" className="space-y-5 p-3">
          {topItems.length > 0 && (
            <div className="space-y-1">{topItems.map(renderLink)}</div>
          )}

          {sections.map((section) => {
            const sectionItems = visibleItems.filter(
              (item) => item.section === section
            );
            if (sectionItems.length === 0) return null;

            return (
              <div key={section}>
                <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {section}
                </p>
                <div className="space-y-1">{sectionItems.map(renderLink)}</div>
              </div>
            );
          })}

          {isSuperAdmin && !actingTenant && (
            <p className="rounded-md bg-slate-800/80 px-3 py-2 text-xs text-slate-400">
              Choose a tenant to see its workspace menu
            </p>
          )}
        </nav>
      </div>

      {!isSuperAdmin && me?.tenant && (
        <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
          <p className="font-medium text-white">{me.tenant.name}</p>
          <p className="mt-0.5">
            Plan: <span className="font-medium text-indigo-300">{me.plan?.name ?? "None"}</span>
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-gray-200 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile overlay sidebar */}
      {open && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] border-r border-gray-200 bg-white shadow-lg">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
