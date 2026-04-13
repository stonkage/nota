/**
 * src/lib/auth.tsx
 * ──────────────────────────────────────────────────────────────
 * - Session cookie config (iron-session)
 * - useAuth() React hook
 * - withAuth() HOC for page-level role enforcement
 */

import type { SessionOptions } from "iron-session";
import { useEffect, useState } from "react";
import type { ComponentType } from "react";

// ─────────────────────────────────────────────────────────────
// Environment (server-side)
// ─────────────────────────────────────────────────────────────
// Fail fast on the server if NOTA_SESSION_SECRET is not configured.
// Skip during the Next.js build phase (env vars aren't injected then).
if (
  typeof window === "undefined" &&
  process.env.NEXT_PHASE !== "phase-production-build" &&
  !process.env.NOTA_SESSION_SECRET
) {
  throw new Error("NOTA_SESSION_SECRET environment variable is required but not set");
}
export const NOTA_SESSION_SECRET = process.env.NOTA_SESSION_SECRET ?? "";

// ─────────────────────────────────────────────────────────────
// iron-session config
// ─────────────────────────────────────────────────────────────
export const SESSION_OPTIONS: SessionOptions = {
  password: NOTA_SESSION_SECRET,
  cookieName: "keepclone_session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "strict" as const,
    maxAge: 60 * 60 * 8, // 8 hours
  },
};

// ─────────────────────────────────────────────────────────────
// Session shape
// ─────────────────────────────────────────────────────────────
export interface SessionUser {
  sub: string;
  username: string;
  email: string | null;
  role: string;
}

export interface SessionData {
  user?: SessionUser;
  token?: string; // JWT for backend API calls (server-side only)
}

declare module "iron-session" {
  interface IronSessionData extends SessionData {}
}

// ─────────────────────────────────────────────────────────────
// useAuth hook (client-side)
// ─────────────────────────────────────────────────────────────
export interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  error: string | null;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    user: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => {
        if (!r.ok) throw new Error("Not authenticated");
        return r.json() as Promise<{ user: SessionUser }>;
      })
      .then(({ user }) => setState({ user, loading: false, error: null }))
      .catch((err: Error) =>
        setState({ user: null, loading: false, error: err.message }),
      );
  }, []);

  return state;
}

// ─────────────────────────────────────────────────────────────
// withAuth HOC (page-level role enforcement)
// ─────────────────────────────────────────────────────────────
export function withAuth<P extends object>(
  Component: ComponentType<P & { user: SessionUser }>,
  requiredRole?: string,
) {
  const displayName = Component.displayName ?? Component.name ?? "Component";

  function ProtectedPage(props: P) {
    const { user, loading, error } = useAuth();

    if (loading) {
      return (
        <div className="flex h-screen items-center justify-center">
          <span>Loading…</span>
        </div>
      );
    }

    if (!user || error) {
      if (typeof window !== "undefined") {
        window.location.href = "/auth/login";
      }
      return null;
    }

    if (requiredRole && user.role !== requiredRole && user.role !== "admin") {
      return (
        <div className="flex h-screen flex-col items-center justify-center gap-4">
          <h1 className="text-2xl font-bold">Access Denied</h1>
          <p className="text-gray-500">
            You need the <strong>{requiredRole}</strong> role to view this page.
          </p>
        </div>
      );
    }

    return <Component {...props} user={user} />;
  }

  ProtectedPage.displayName = `withAuth(${displayName})`;
  return ProtectedPage;
}
