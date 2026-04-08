/**
 * GET /api/auth/oidc-config
 *
 * Public proxy: returns the OIDC configuration needed by the login page
 * (enabled flag, display name). Proxies to the backend but never exposes
 * the client secret.
 */

import type { NextApiRequest, NextApiResponse } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();

  try {
    const backendRes = await fetch(`${BACKEND_URL}/auth/oidc/config`);
    const data: unknown = await backendRes.json();
    return res.status(backendRes.status).json(data);
  } catch {
    return res.status(502).json({ error: "Backend unavailable" });
  }
}
