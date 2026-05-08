import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import { clearSessionOn401 } from "@/lib/proxy";
import { isPositiveInt } from "@/lib/validate";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "PATCH") return res.status(405).end();
  const session = await getIronSession<SessionData>(req, res, SESSION_OPTIONS);
  if (!session.user || !session.token) return res.status(401).json({ error: "Not authenticated" });

  const { id } = req.query;
  if (!isPositiveInt(id)) return res.status(400).json({ error: "Invalid user ID" });
  const backendRes = await fetch(`${BACKEND_URL}/admin/users/${id}/set-oidc`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(req.body),
  });
  await clearSessionOn401(session, backendRes);
  const data: unknown = await backendRes.json();
  return res.status(backendRes.status).json(data);
}
