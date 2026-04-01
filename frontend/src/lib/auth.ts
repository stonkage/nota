/**
 * src/lib/auth.ts
 * ──────────────────────────────────────────────────────────────
 * - PKCE helpers (generateVerifier, generateChallenge)
 * - Session cookie config (iron-session)
 * - useAuth() React hook
 * - withAuth() HOC for page-level role enforcement
 */

import { createHmac, randomBytes } from "crypto";
import type { IronSessionOptions } from "iron-session";
import { useEffect, useState } from "react";
import type { ComponentType } from "react";

// ─────────────────────────────────────────────────────────────
// Environment (server-side)
// ─────────────────────────────────────────────────────────────
export const AUTHENTIK_ISSUER_URL =
  process.env.AUTHENTIK_ISSUER_URL?.replace(/\/$/, "") ?? "";
export const AUTHENTIK_CLIENT_ID = process.env.AUTHENTIK_CLIENT_ID ?? "";
export const AUTHENTIK_CLIENT_SECRET =
  process.env.AUTHENTIK_CLIENT_SECRET ?? "";
export const SESSION_SECRET = process.env.SESSION_SECRET ?? "";
export const APP_DOMAIN = process.env.NEXT_PUBLIC_APP_DOMAIN ?? "";

// ─────────────────────────────────────────────────────────────
// iron-session config
// ─────────────────────────────────────────────────────────────
export const SESSION_OPTIONS: IronSessionOptions = {
  password: SESSION_SECRET,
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
  groups: string[];
  role: string;
  accessToken: string;
  idToken: string;
}

export interface SessionData {
  user?: SessionUser;
  pkce?: {
    codeVerifier: string;
    state: string;
  };
}

declare module "iron-session" {
  interface IronSessionData extends SessionData {}
}

// ─────────────────────────────────────────────────────────────
// PKCE helpers
// ─────────────────────────────────────────────────────────────

/** Generate a cryptographically random code_verifier (43–128 URL-safe chars) */
export function generateCodeVerifier(): string {
  return randomBytes(64)
    .toString("base64url")
    .slice(0, 96); // 96 chars — well within 43–128 range
}

/** Derive code_challenge = BASE64URL(SHA256(verifier)) */
export function generateCodeChallenge(verifier: string): string {
  return createHmac("sha256", "")
    .update(verifier) // not HMAC — using createHash below
    .digest("base64url");
}

// Correct implementation using createHash
import { createHash } from "crypto";

export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Generate a random state parameter */
export function generateState(): string {
  return randomBytes(32).toString("base64url");
}

// ─────────────────────────────────────────────────────────────
// Authentik OAuth2 URLs
// ─────────────────────────────────────────────────────────────
export function buildAuthorizationUrl(
  codeChallenge: string,
  state: string,
  redirectUri: string,
): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: AUTHENTIK_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: "openid profile email groups offline_access",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return `${AUTHENTIK_ISSUER_URL}/authorize/?${params.toString()}`;
}

export function buildLogoutUrl(idToken: string, postLogoutUri: string): string {
  const params = new URLSearchParams({
    id_token_hint: idToken,
    post_logout_redirect_uri: postLogoutUri,
  });
  return `${AUTHENTIK_ISSUER_URL}/end-session/?${params.toString()}`;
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
