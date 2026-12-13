"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, setApiToken, setUnauthorizedHandler } from "@/lib/api";
import type {
  AuthResponse,
  HouseholdRelationship,
  Membership,
  User,
} from "@/lib/types";

const TOKEN_KEY = "taxis_auth_token";
const SLUG_KEY = "taxis_active_slug";

interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  inviteCode?: string;
  householdId?: string;
  householdName?: string;
  householdRelationship?: HouseholdRelationship;
}

interface AuthContextValue {
  ready: boolean;
  token: string | null;
  user: User | null;
  memberships: Membership[];
  activeSlug: string | null;
  activeMembership: Membership | null;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (input: RegisterInput) => Promise<AuthResponse>;
  logout: () => void;
  refreshMe: (preferredSlug?: string) => Promise<Membership[]>;
  setActiveSlug: (slug: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveSlug(
  memberships: Membership[],
  preferred?: string | null
): string | null {
  if (memberships.length === 0) return null;
  if (preferred && memberships.some((m) => m.organization.slug === preferred)) {
    return preferred;
  }
  return memberships[0].organization.slug;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeSlug, setActiveSlugState] = useState<string | null>(null);

  const clearSession = useCallback(() => {
    setApiToken(null);
    setToken(null);
    setUser(null);
    setMemberships([]);
    setActiveSlugState(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(SLUG_KEY);
    }
  }, []);

  const logout = useCallback(() => {
    clearSession();
    router.replace("/login");
  }, [clearSession, router]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      router.replace("/login");
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession, router]);

  const setActiveSlug = useCallback((slug: string) => {
    setActiveSlugState(slug);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SLUG_KEY, slug);
    }
  }, []);

  const applySession = useCallback(
    (
      nextToken: string,
      nextUser: User,
      nextMemberships: Membership[],
      preferredSlug?: string | null
    ) => {
      setApiToken(nextToken);
      setToken(nextToken);
      setUser(nextUser);
      setMemberships(nextMemberships);

      const storedSlug =
        preferredSlug ??
        (typeof window !== "undefined"
          ? window.localStorage.getItem(SLUG_KEY)
          : null);
      const nextSlug = resolveSlug(nextMemberships, storedSlug);
      setActiveSlugState(nextSlug);

      if (typeof window !== "undefined") {
        window.localStorage.setItem(TOKEN_KEY, nextToken);
        if (nextSlug) {
          window.localStorage.setItem(SLUG_KEY, nextSlug);
        } else {
          window.localStorage.removeItem(SLUG_KEY);
        }
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const storedToken =
        typeof window !== "undefined"
          ? window.localStorage.getItem(TOKEN_KEY)
          : null;
      const storedSlug =
        typeof window !== "undefined"
          ? window.localStorage.getItem(SLUG_KEY)
          : null;

      if (!storedToken) {
        if (!cancelled) setReady(true);
        return;
      }

      setApiToken(storedToken);
      try {
        const me = await api.me(storedToken);
        if (cancelled) return;
        applySession(storedToken, me.user, me.memberships, storedSlug);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
        } else {
          // Network or server error during hydration: clear invalid/unverified session
          clearSession();
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthResponse> => {
      const res = await api.login({ email: email.trim(), password });
      applySession(res.token, res.user, res.memberships);
      return res;
    },
    [applySession]
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthResponse> => {
      const payload: RegisterInput = {
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        email: input.email.trim(),
        password: input.password,
      };
      if (input.inviteCode && input.inviteCode.trim()) {
        payload.inviteCode = input.inviteCode.trim();
      }
      if (input.householdId && input.householdId.trim()) {
        payload.householdId = input.householdId.trim();
      } else if (input.householdName && input.householdName.trim()) {
        payload.householdName = input.householdName.trim();
      }
      if (input.householdRelationship) {
        payload.householdRelationship = input.householdRelationship;
      }
      const res = await api.register(payload);
      applySession(res.token, res.user, res.memberships);
      return res;
    },
    [applySession]
  );

  const refreshMe = useCallback(
    async (preferredSlug?: string): Promise<Membership[]> => {
      const activeToken =
        token ??
        (typeof window !== "undefined"
          ? window.localStorage.getItem(TOKEN_KEY)
          : null);
      if (!activeToken) return [];
      const me = await api.me(activeToken);
      applySession(
        activeToken,
        me.user,
        me.memberships,
        preferredSlug ?? activeSlug
      );
      return me.memberships;
    },
    [token, activeSlug, applySession]
  );

  const activeMembership = useMemo(() => {
    if (!activeSlug) return null;
    return (
      memberships.find((m) => m.organization.slug === activeSlug) ??
      memberships[0] ??
      null
    );
  }, [memberships, activeSlug]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      token,
      user,
      memberships,
      activeSlug,
      activeMembership,
      login,
      register,
      logout,
      refreshMe,
      setActiveSlug,
    }),
    [
      ready,
      token,
      user,
      memberships,
      activeSlug,
      activeMembership,
      login,
      register,
      logout,
      refreshMe,
      setActiveSlug,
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
