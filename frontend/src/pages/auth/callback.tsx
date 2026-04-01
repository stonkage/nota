import type { GetServerSideProps } from "next";
import { getIronSession } from "iron-session";
import {
  SESSION_OPTIONS,
  AUTHENTIK_ISSUER_URL,
  AUTHENTIK_CLIENT_ID,
  AUTHENTIK_CLIENT_SECRET,
} from "@/lib/auth";
import type { SessionData, SessionUser } from "@/lib/auth";
import * as jose from "jose";

export default function CallbackPage() {
  return null;
}

export const getServerSideProps: GetServerSideProps = async ({ req, res, query }) => {
  const session = await getIronSession<SessionData>(
    req as unknown as Request,
    res as unknown as Response,
    SESSION_OPTIONS,
  );

  // ── Validate state ─────────────────────────────────────────────────────
  const returnedState = typeof query.state === "string" ? query.state : null;
  const code = typeof query.code === "string" ? query.code : null;

  if (!code) {
    return { redirect: { destination: "/auth/login?error=no_code", permanent: false } };
  }

  if (!returnedState || !session.pkce || returnedState !== session.pkce.state) {
    return { redirect: { destination: "/auth/login?error=state_mismatch", permanent: false } };
  }

  const { codeVerifier } = session.pkce;

  // ── Exchange code for tokens ───────────────────────────────────────────
  const redirectUri = `https://${process.env.NEXT_PUBLIC_APP_DOMAIN}/auth/callback`;

  let tokenResponse: Response;
  try {
    tokenResponse = await fetch(`${AUTHENTIK_ISSUER_URL}/token/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: AUTHENTIK_CLIENT_ID,
        client_secret: AUTHENTIK_CLIENT_SECRET,
        code_verifier: codeVerifier,
      }),
    });
  } catch {
    return { redirect: { destination: "/auth/login?error=token_fetch_failed", permanent: false } };
  }

  if (!tokenResponse.ok) {
    return { redirect: { destination: "/auth/login?error=token_error", permanent: false } };
  }

  const tokens = (await tokenResponse.json()) as {
    access_token: string;
    id_token: string;
    token_type: string;
  };

  // ── Decode ID token claims (already validated by Authentik) ───────────
  const idClaims = jose.decodeJwt(tokens.id_token);

  const groups = Array.isArray(idClaims["groups"])
    ? (idClaims["groups"] as string[])
    : [];

  const role =
    groups.includes("admins")
      ? "admin"
      : groups.includes("editors")
      ? "editor"
      : "viewer";

  const user: SessionUser = {
    sub: idClaims.sub ?? "",
    username:
      typeof idClaims["preferred_username"] === "string"
        ? idClaims["preferred_username"]
        : typeof idClaims.name === "string"
        ? idClaims.name
        : "",
    email: typeof idClaims.email === "string" ? idClaims.email : null,
    groups,
    role,
    accessToken: tokens.access_token,
    idToken: tokens.id_token,
  };

  // ── Persist session ────────────────────────────────────────────────────
  session.user = user;
  session.pkce = undefined;
  await (session as unknown as { save: () => Promise<void> }).save();

  return { redirect: { destination: "/dashboard", permanent: false } };
};
