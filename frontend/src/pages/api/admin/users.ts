import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import { clearSessionOn401 } from "@/lib/proxy";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).end();
  const session = await getIronSession<SessionData>(req, res, SESSION_OPTIONS);
  if (!session.user || !session.token) return res.status(401).json({ error: "Not authenticated" });

  const backendRes = await fetch(`${BACKEND_URL}/admin/users`, {
    method: req.method,
    headers: {
      Authorization: `Bearer ${session.token}`,
      ...(req.method === "POST" ? { "Content-Type": "application/json" } : {}),
    },
    ...(req.method === "POST" ? { body: JSON.stringify(req.body) } : {}),
  });
  await clearSessionOn401(session, backendRes);
  const data: unknown = await backendRes.json();
  return res.status(backendRes.status).json(data);
}
