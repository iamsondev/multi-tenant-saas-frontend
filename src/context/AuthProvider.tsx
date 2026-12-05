"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  apiFetch,
  clearToken,
  getActingTenantId,
  getToken,
  setActingTenantId,
  setToken,
  setUnauthorizedHandler,
} from "@/lib/api";
import type { LoginResponse, Me, Role, TenantDetail } from "@/lib/types";

export interface ActingTenant {
  id: string;
  name: string;
  slug: string;
}

interface AuthContextValue {
  token: string | null;
  me: Me | null;
  loading: boolean;
  actingTenant: ActingTenant | null;
  isSuperAdmin: boolean;
  role: Role | null;
  effectiveFeatures: string[];
  login: (
    email: string,
    password: string,
    tenantSlug?: string,
    onSlow?: () => void
  ) => Promise<Me>;
  logout: () => void;
  refreshMe: () => Promise<Me>;
  setActingTenant: (tenant: ActingTenant | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Provides authentication state and helpers to the client app.
 * Note: This state is only for UI convenience; the back-end enforces all
 * authentication, role, tenant-isolation, and feature-gating rules.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Initialize as null/true so SSR and initial client render match (avoiding hydration mismatch).
  const [token, setTokenState] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [actingTenant, setActingTenantState] = useState<ActingTenant | null>(null);
  const [actingTenantFeatures, setActingTenantFeatures] = useState<string[]>([]);

  const clearAuthState = useCallback(() => {
    clearToken();
    setActingTenantId(null);
    setTokenState(null);
    setMe(null);
    setActingTenantState(null);
    setActingTenantFeatures([]);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearAuthState);
    return () => setUnauthorizedHandler(null);
  }, [clearAuthState]);

  useEffect(() => {
    let cancelled = false;

    async function initAuth() {
      const storedToken = getToken();
      if (!storedToken) {
        if (!cancelled) setLoading(false);
        return;
      }

      if (!cancelled) setTokenState(storedToken);

      try {
        const meRes = await apiFetch<Me>("/api/me");
        if (cancelled) return;
        setMe(meRes.data);

        // If a Super Admin had an acting tenant selected, restore its details and features.
        if (meRes.data.user.role === "SUPER_ADMIN") {
          const storedTenantId = getActingTenantId();
          if (storedTenantId) {
            try {
              const tenantRes = await apiFetch<TenantDetail>(
                `/api/admin/tenants/${storedTenantId}`
              );
              if (!cancelled) {
                setActingTenantState({
                  id: tenantRes.data.id,
                  name: tenantRes.data.name,
                  slug: tenantRes.data.slug,
                });
                setActingTenantFeatures(tenantRes.data.plan.enabledFeatures);
              }
            } catch {
              setActingTenantId(null);
            }
          }
        } else {
          setActingTenantId(null);
        }
      } catch {
        if (!cancelled) clearAuthState();
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    initAuth();
    return () => {
      cancelled = true;
    };
  }, [clearAuthState]);

  const login = useCallback(
    async (
      email: string,
      password: string,
      tenantSlug?: string,
      onSlow?: () => void
    ): Promise<Me> => {
      const payload = tenantSlug
        ? { email, password, tenantSlug }
        : { email, password };

      const loginRes = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
        onSlow,
      });

      setToken(loginRes.data.token);
      setTokenState(loginRes.data.token);
      setActingTenantId(null);
      setActingTenantState(null);
      setActingTenantFeatures([]);

      const meRes = await apiFetch<Me>("/api/me", { onSlow });
      setMe(meRes.data);
      return meRes.data;
    },
    []
  );

  const logout = useCallback(() => {
    clearAuthState();
  }, [clearAuthState]);

  const refreshMe = useCallback(async (): Promise<Me> => {
    const meRes = await apiFetch<Me>("/api/me");
    setMe(meRes.data);
    return meRes.data;
  }, []);

  const setActingTenant = useCallback(
    (tenant: ActingTenant | null) => {
      if (me?.user.role !== "SUPER_ADMIN") {
        setActingTenantId(null);
        setActingTenantState(null);
        setActingTenantFeatures([]);
        return;
      }

      setActingTenantId(tenant ? tenant.id : null);
      setActingTenantState(tenant);

      if (!tenant) {
        setActingTenantFeatures([]);
        return;
      }

      apiFetch<TenantDetail>(`/api/admin/tenants/${tenant.id}`)
        .then((res) => {
          setActingTenantFeatures(res.data.plan.enabledFeatures);
        })
        .catch(() => {
          setActingTenantFeatures([]);
        });
    },
    [me?.user.role]
  );

  const role: Role | null = me?.user.role ?? null;
  const isSuperAdmin = role === "SUPER_ADMIN";

  const effectiveFeatures = useMemo(() => {
    if (isSuperAdmin) {
      return actingTenant ? actingTenantFeatures : [];
    }
    return me?.features ?? [];
  }, [isSuperAdmin, actingTenant, actingTenantFeatures, me?.features]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      me,
      loading,
      actingTenant,
      isSuperAdmin,
      role,
      effectiveFeatures,
      login,
      logout,
      refreshMe,
      setActingTenant,
    }),
    [
      token,
      me,
      loading,
      actingTenant,
      isSuperAdmin,
      role,
      effectiveFeatures,
      login,
      logout,
      refreshMe,
      setActingTenant,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
