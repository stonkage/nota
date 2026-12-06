import type { NextApiRequest, NextApiResponse } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

/*
 * The public API for scripts and other apps (/api/v1/...). Callers send a personal API token
 * ("Authorization: Bearer nota_...", made in Profile, API tokens). This only forwards the
 * request; the backend checks the token and limits it to its notes (list and update only).
 * Session cookies are not used here, so a browser page cannot be tricked into calling it.
 */
export async function forwardWithApiToken(req: NextApiRequest, res: NextApiResponse, backendPath: string, method: string): Promise<unknown> {
  const auth = req.headers.authorization ?? "";
  if (!auth.startsWith("Bearer nota_")) {
    res.setHeader("WWW-Authenticate", "Bearer");
    return res.status(401).json({ error: "Send an API token: Authorization: Bearer nota_..." });
  }
  let backendRes: Response;
  try {
    backendRes = await fetch(`${BACKEND_URL}${backendPath}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: method === "GET" ? undefined : JSON.stringify(req.body ?? {}),
    });
  } catch {
    return res.status(502).json({ error: "Backend unavailable" });
  }
  res.setHeader("Cache-Control", "no-store");
  if (backendRes.status === 204) return res.status(204).end();
  const data: unknown = await backendRes.json();
  return res.status(backendRes.status).json(data);
}
