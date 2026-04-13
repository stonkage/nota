/**
 * /auth/callback
 *
 * OIDC redirect target. The provider sends the user here with ?code=&state=.
 * getServerSideProps verifies the HMAC state, exchanges the code via the backend,
 * stores the session, and redirects to the dashboard.
 *
 * If no code is present (e.g. direct navigation), redirects to login.
 */

import type { GetServerSideProps } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData, SessionUser } from "@/lib/auth";
import { verifyOidcState } from "@/lib/oidc-state";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";
const APP_ORIGIN = process.env.NOTA_APP_ORIGIN ?? "http://localhost:3000";

export default function CallbackPage() {
  return null;
}

export const getServerSideProps: GetServerSideProps = async ({ req, res, query }) => {
  const code = typeof query.code === "string" ? query.code : null;
  const state = typeof query.state === "string" ? query.state : null;

  // No code → not an OIDC callback, go home
  if (!code || !state) {
    return { redirect: { destination: "/dashboard", permanent: false } };
  }

  // Verify HMAC-signed state (CSRF protection)
  if (!verifyOidcState(state)) {
    return { redirect: { destination: "/auth/login?error=invalid_state", permanent: false } };
  }

  // Exchange code for tokens via the backend
  let backendData: {
    access_token: string;
    session_lifetime_days?: number;
    user: { sub: string; username: string; email: string | null; role: string };
  };

  try {
    const backendRes = await fetch(`${BACKEND_URL}/auth/oidc/callback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, redirect_uri: `${APP_ORIGIN}/auth/callback` }),
    });
    if (!backendRes.ok) {
      console.error("OIDC callback error:", await backendRes.text());
      return { redirect: { destination: "/auth/login?error=oidc_failed", permanent: false } };
    }
    backendData = (await backendRes.json()) as typeof backendData;
  } catch (err) {
    console.error("OIDC callback fetch error:", err);
    return { redirect: { destination: "/auth/login?error=oidc_failed", permanent: false } };
  }

  // Create iron-session with the backend JWT
  const lifetimeDays = backendData.session_lifetime_days ?? 30;
  const sessionOptions = {
    ...SESSION_OPTIONS,
    cookieOptions: {
      ...SESSION_OPTIONS.cookieOptions,
      maxAge: lifetimeDays * 24 * 60 * 60,
    },
  };

  const session = await getIronSession<SessionData>(
    req as unknown as Request,
    res as unknown as Response,
    sessionOptions,
  );

  const user: SessionUser = {
    sub: backendData.user.sub,
    username: backendData.user.username,
    email: backendData.user.email,
    role: backendData.user.role,
  };
  session.user = user;
  session.token = backendData.access_token;
  await (session as unknown as { save: () => Promise<void> }).save();

  return { redirect: { destination: "/dashboard", permanent: false } };
};
