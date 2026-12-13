import * as SecureStore from 'expo-secure-store';
import * as SplashScreen from 'expo-splash-screen';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { api, setApiToken, setUnauthorizedHandler } from './api';
import type { Membership, User } from './types';

const TOKEN_STORAGE_KEY = 'taxis_auth_token';
const SLUG_STORAGE_KEY = 'taxis_active_slug';

async function storageGet(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
        return null;
      }
      return window.localStorage.getItem(key);
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function storageSet(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
        window.localStorage.setItem(key, value);
      }
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore storage quota or private-mode write failures
  }
}

async function storageRemove(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
        window.localStorage.removeItem(key);
      }
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore storage removal errors
  }
}

function resolveSlug(memberships: Membership[], preferredSlug?: string | null): string | null {
  if (memberships.length === 0) return null;
  if (preferredSlug && memberships.some((m) => m.organization.slug === preferredSlug)) {
    return preferredSlug;
  }
  return memberships[0].organization.slug;
}

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  inviteCode?: string;
}

export interface AuthContextValue {
  token: string | null;
  user: User | null;
  memberships: Membership[];
  activeSlug: string | null;
  activeMembership: Membership | null;
  ready: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: (preferredSlug?: string) => Promise<void>;
  setActiveSlug: (slug: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeSlug, setActiveSlugState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const activeSlugRef = useRef<string | null>(null);

  useEffect(() => {
    activeSlugRef.current = activeSlug;
  }, [activeSlug]);

  const clearSession = useCallback(async (notice?: string) => {
    setApiToken(null);
    setToken(null);
    setUser(null);
    setMemberships([]);
    setActiveSlugState(null);
    if (notice) {
      setSessionNotice(notice);
    }
    await Promise.all([storageRemove(TOKEN_STORAGE_KEY), storageRemove(SLUG_STORAGE_KEY)]);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearSession('Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      try {
        const [storedToken, storedSlug] = await Promise.all([
          storageGet(TOKEN_STORAGE_KEY),
          storageGet(SLUG_STORAGE_KEY),
        ]);

        if (!storedToken) {
          return;
        }

        setApiToken(storedToken);
        const me = await api.me(storedToken);
        if (cancelled) return;

        const nextSlug = resolveSlug(me.memberships, storedSlug);
        setToken(storedToken);
        setUser(me.user);
        setMemberships(me.memberships);
        setActiveSlugState(nextSlug);
        if (nextSlug) {
          await storageSet(SLUG_STORAGE_KEY, nextSlug);
        } else {
          await storageRemove(SLUG_STORAGE_KEY);
        }
      } catch {
        if (!cancelled) {
          setApiToken(null);
          await storageRemove(TOKEN_STORAGE_KEY);
        }
      } finally {
        if (!cancelled) {
          setReady(true);
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    }

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const applyAuthSession = useCallback(
    async (
      nextToken: string,
      nextUser: User,
      nextMemberships: Membership[],
      preferredSlug?: string | null
    ) => {
      setApiToken(nextToken);
      const nextSlug = resolveSlug(nextMemberships, preferredSlug);
      setToken(nextToken);
      setUser(nextUser);
      setMemberships(nextMemberships);
      setActiveSlugState(nextSlug);
      setSessionNotice(null);

      await storageSet(TOKEN_STORAGE_KEY, nextToken);
      if (nextSlug) {
        await storageSet(SLUG_STORAGE_KEY, nextSlug);
      } else {
        await storageRemove(SLUG_STORAGE_KEY);
      }
    },
    []
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email.trim(), password);
      await applyAuthSession(res.token, res.user, res.memberships, activeSlugRef.current);
    },
    [applyAuthSession]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const trimmedCode = payload.inviteCode?.trim();
      const res = await api.register({
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        email: payload.email.trim(),
        password: payload.password,
        ...(trimmedCode ? { inviteCode: trimmedCode } : {}),
      });
      await applyAuthSession(res.token, res.user, res.memberships);
    },
    [applyAuthSession]
  );

  const logout = useCallback(async () => {
    setSessionNotice(null);
    await clearSession();
  }, [clearSession]);

  const refreshMe = useCallback(async (preferredSlug?: string) => {
    const me = await api.me();
    const nextSlug = resolveSlug(me.memberships, preferredSlug ?? activeSlugRef.current);
    setUser(me.user);
    setMemberships(me.memberships);
    setActiveSlugState(nextSlug);
    if (nextSlug) {
      await storageSet(SLUG_STORAGE_KEY, nextSlug);
    } else {
      await storageRemove(SLUG_STORAGE_KEY);
    }
  }, []);

  const setActiveSlug = useCallback(async (slug: string) => {
    setActiveSlugState(slug);
    await storageSet(SLUG_STORAGE_KEY, slug);
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.organization.slug === activeSlug) ?? null,
    [memberships, activeSlug]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      memberships,
      activeSlug,
      activeMembership,
      ready,
      sessionNotice,
      clearSessionNotice,
      login,
      register,
      logout,
      refreshMe,
      setActiveSlug,
    }),
    [
      token,
      user,
      memberships,
      activeSlug,
      activeMembership,
      ready,
      sessionNotice,
      clearSessionNotice,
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
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
