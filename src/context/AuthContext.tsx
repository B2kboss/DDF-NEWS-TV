import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { parseJsonResponse } from '../lib/safeJson.ts';
import type { AuthUser, NotificationItem, Reporter } from '../types/news.ts';

interface AuthContextValue {
  user: AuthUser | null;
  reporter: Reporter | null;
  notifications: NotificationItem[];
  token: string | null;
  needsSetup: boolean;
  hasEnvAdminPasscode: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  bootstrapSuperAdmin: (email: string, fullName: string, password: string) => Promise<void>;
  passcodeLogin: (passcode: string) => Promise<void>;
  logout: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  refreshMe: () => Promise<void>;
  markNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Keep Bearer token strictly in React memory (never localStorage/sessionStorage);
  // HttpOnly session cookie is also carried via credentials: 'include'.
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [reporter, setReporter] = useState<Reporter | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [hasEnvAdminPasscode, setHasEnvAdminPasscode] = useState(false);
  const [loading, setLoading] = useState(true);

  const checkAuthStatus = useCallback(async () => {
    try {
      const [statusRes, meRes] = await Promise.all([
        fetch('/api/auth/status', { credentials: 'include' }),
        fetch('/api/auth/me', {
          credentials: 'include',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }),
      ]);

      if (statusRes.ok) {
        const data = await parseJsonResponse<{
          needsSetup: boolean;
          hasEnvAdminPasscode: boolean;
        }>(statusRes);
        setNeedsSetup(Boolean(data.needsSetup));
        setHasEnvAdminPasscode(Boolean(data.hasEnvAdminPasscode));
      }

      if (meRes.ok) {
        const meData = await parseJsonResponse<{
          user: AuthUser;
          reporter: Reporter | null;
          notifications: NotificationItem[];
          token?: string;
        }>(meRes);
        setUser(meData.user);
        setReporter(meData.reporter);
        setNotifications(meData.notifications || []);
        if (meData.token) {
          setToken(meData.token);
        }
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      if (!token && !user) {
        throw new Error('লগইন করা নেই।');
      }
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, {
        ...init,
        credentials: init.credentials ?? 'include',
        headers,
      });
    },
    [token, user],
  );

  const refreshMe = useCallback(async () => {
    if (!token && !user) return;
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      headers,
    });
    if (res.ok) {
      const data = await parseJsonResponse<{
        user: AuthUser;
        reporter: Reporter | null;
        notifications: NotificationItem[];
        token?: string;
      }>(res);
      setUser(data.user);
      setReporter(data.reporter);
      setNotifications(data.notifications || []);
      if (data.token && data.token !== token) {
        setToken(data.token);
      }
    }
  }, [token, user]);

  useEffect(() => {
    if (token) {
      refreshMe();
    }
  }, [token, refreshMe]);

  const login = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonResponse<{ token: string; user: AuthUser; error?: string }>(
      res,
      'লগইন ব্যর্থ হয়েছে।',
    );
    if (!res.ok) throw new Error(data.error || 'লগইন ব্যর্থ হয়েছে।');
    setToken(data.token);
    setUser(data.user);
    setNeedsSetup(false);
  };

  const bootstrapSuperAdmin = async (email: string, fullName: string, password: string) => {
    const res = await fetch('/api/auth/bootstrap', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email, full_name: fullName, password }),
    });
    const data = await parseJsonResponse<{ token: string; user: AuthUser; error?: string }>(
      res,
      'সুপার অ্যাডমিন তৈরি করা যায়নি।',
    );
    if (!res.ok) throw new Error(data.error || 'সুপার অ্যাডমিন তৈরি করা যায়নি।');
    setToken(data.token);
    setUser(data.user);
    setNeedsSetup(false);
  };

  const passcodeLogin = async (passcode: string) => {
    const res = await fetch('/api/auth/passcode-login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ passcode }),
    });
    const data = await parseJsonResponse<{ token: string; user: AuthUser; error?: string }>(
      res,
      'পাসকোড যাচাই ব্যর্থ হয়েছে।',
    );
    if (!res.ok) throw new Error(data.error || 'পাসকোড যাচাই ব্যর্থ হয়েছে।');
    setToken(data.token);
    setUser(data.user);
    setNeedsSetup(false);
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch {
      // ignore network error during logout
    }
    setToken(null);
    setUser(null);
    setReporter(null);
    setNotifications([]);
  };

  const markNotificationsRead = async () => {
    if (!token && !user) return;
    await authFetch('/api/auth/notifications/read', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        reporter,
        notifications,
        token,
        needsSetup,
        hasEnvAdminPasscode,
        loading,
        login,
        bootstrapSuperAdmin,
        passcodeLogin,
        logout,
        authFetch,
        refreshMe,
        markNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
