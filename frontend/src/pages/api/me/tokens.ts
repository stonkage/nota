import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import { clearSessionOn401 } from "@/lib/proxy";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

/* Personal API tokens of the signed-in user: GET lists them, POST makes one (returned once). */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).end();
  const session = await getIronSession<SessionData>(req, res, SESSION_OPTIONS);
  if (!session.user || !session.token) return res.status(401).json({ error: "Not authenticated" });

  const backendRes = await fetch(`${BACKEND_URL}/me/tokens`, {
    method: req.method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
    body: req.method === "POST" ? JSON.stringify(req.body) : undefined,
  });
  await clearSessionOn401(session, backendRes);
  const data: unknown = await backendRes.json();
  return res.status(backendRes.status).json(data);
}
