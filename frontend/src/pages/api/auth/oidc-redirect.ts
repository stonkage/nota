/**
 * GET /api/auth/oidc-redirect
 *
 * Builds the OIDC authorisation URL and returns it to the client.
 * Steps:
 *   1. Fetch OIDC config from backend (provider URL, client ID, scopes).
 *   2. Fetch the provider's discovery document to get authorization_endpoint.
 *   3. Generate an HMAC-signed state token (CSRF protection).
 *   4. Return { url } — the client performs the redirect.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { generateOidcState } from "@/lib/oidc-state";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";
const APP_ORIGIN = process.env.NOTA_APP_ORIGIN ?? "http://localhost:3000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();

  // Fetch OIDC config
  let cfg: { enabled: boolean; client_id: string; provider_url: string; scopes: string };
  try {
    const cfgRes = await fetch(`${BACKEND_URL}/auth/oidc/config`);
    cfg = (await cfgRes.json()) as typeof cfg;
  } catch {
    return res.status(502).json({ error: "Backend unavailable" });
  }

  if (!cfg.enabled) {
    return res.status(404).json({ error: "OIDC not enabled" });
  }
  if (!cfg.provider_url || !cfg.client_id) {
    return res.status(503).json({ error: "OIDC not fully configured" });
  }

  // Fetch OIDC discovery document
  let authorizationEndpoint: string;
  const discoUrl = `${cfg.provider_url.replace(/\/$/, "")}/.well-known/openid-configuration`;
  try {
    const discoRes = await fetch(discoUrl);
    if (!discoRes.ok) {
      return res.status(502).json({
        error: `OIDC discovery returned HTTP ${discoRes.status} for ${discoUrl}`,
      });
    }
    const ct = discoRes.headers.get("content-type") ?? "";
    if (!ct.includes("json")) {
      return res.status(502).json({
        error: `OIDC discovery returned non-JSON response (${ct}) for ${discoUrl}`,
      });
    }
    const disco = (await discoRes.json()) as { authorization_endpoint?: string };
    authorizationEndpoint = disco.authorization_endpoint ?? "";
    if (!authorizationEndpoint) {
      return res.status(502).json({ error: `No authorization_endpoint in discovery doc at ${discoUrl}` });
    }
  } catch (err) {
    return res.status(502).json({ error: `OIDC discovery failed for ${discoUrl}: ${String(err)}` });
  }

  // Build authorisation URL
  const state = generateOidcState();
  const redirectUri = `${APP_ORIGIN}/auth/callback`;

  const authUrl = new URL(authorizationEndpoint);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", cfg.client_id);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", cfg.scopes);
  authUrl.searchParams.set("state", state);

  return res.status(200).json({ url: authUrl.toString() });
}
