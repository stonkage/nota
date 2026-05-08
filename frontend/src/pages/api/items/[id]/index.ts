import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import { clearSessionOn401 } from "@/lib/proxy";
import { isPositiveInt } from "@/lib/validate";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "PUT" && req.method !== "PATCH" && req.method !== "DELETE") return res.status(405).end();

  const session = await getIronSession<SessionData>(req, res, SESSION_OPTIONS);
  if (!session.user || !session.token) return res.status(401).json({ error: "Not authenticated" });

  const { id } = req.query;
  if (!isPositiveInt(id)) return res.status(400).json({ error: "Invalid item ID" });

  // Backend only has PUT; forward PATCH as PUT (both support partial updates via exclude_none)
  const backendMethod = req.method === "PATCH" ? "PUT" : req.method;
  const backendRes = await fetch(`${BACKEND_URL}/items/${id}`, {
    method: backendMethod,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
    body: req.method !== "DELETE" ? JSON.stringify(req.body) : undefined,
  });
  await clearSessionOn401(session, backendRes);

  if (backendRes.status === 204) return res.status(204).end();
  const data: unknown = await backendRes.json();
  return res.status(backendRes.status).json(data);
}
