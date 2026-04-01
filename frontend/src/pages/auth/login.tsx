import type { GetServerSideProps } from "next";
import { getIronSession } from "iron-session";
import type { IncomingMessage, ServerResponse } from "http";
import {
  SESSION_OPTIONS,
  AUTHENTIK_ISSUER_URL,
  AUTHENTIK_CLIENT_ID,
  generateCodeVerifier,
  pkceChallenge,
  generateState,
} from "@/lib/auth";
import type { SessionData } from "@/lib/auth";

// This page has no UI — it immediately redirects server-side.
export default function LoginPage() {
  return null;
}

export const getServerSideProps: GetServerSideProps = async ({ req, res, query }) => {
  const session = await getIronSession<SessionData>(
    req as unknown as Request,
    res as unknown as Response,
    SESSION_OPTIONS,
  );

  // If already logged in, go straight to dashboard
  if (session.user) {
    return { redirect: { destination: "/dashboard", permanent: false } };
  }

  // Generate PKCE values
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = pkceChallenge(codeVerifier);
  const state = generateState();

  // Store verifier + state in session BEFORE redirect
  session.pkce = { codeVerifier, state };
  await (session as unknown as { save: () => Promise<void> }).save();

  const redirectParam = typeof query.redirect === "string" ? query.redirect : "/dashboard";
  const redirectUri = `https://${process.env.NEXT_PUBLIC_APP_DOMAIN}/auth/callback`;

  const params = new URLSearchParams({
    response_type: "code",
    client_id: AUTHENTIK_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: "openid profile email groups offline_access",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    // Pass the original destination through so callback can redirect there
    ui_locales: redirectParam,
  });

  const authUrl = `${AUTHENTIK_ISSUER_URL}/authorize/?${params.toString()}`;

  return {
    redirect: {
      destination: authUrl,
      permanent: false,
    },
  };
};
