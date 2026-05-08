import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import { clearSessionOn401 } from "@/lib/proxy";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

// 1 MB raw + ~33% base64 overhead + JSON wrapper → 1.5mb ceiling matches backend limit
export const config = { api: { bodyParser: { sizeLimit: "1.5mb" } } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();

  const session = await getIronSession<SessionData>(req, res, SESSION_OPTIONS);
  if (!session.user || !session.token) return res.status(401).json({ error: "Not authenticated" });

  const backendRes = await fetch(`${BACKEND_URL}/me/avatar`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(req.body),
  });
  await clearSessionOn401(session, backendRes);

  const data: unknown = await backendRes.json();
  return res.status(backendRes.status).json(data);
}
