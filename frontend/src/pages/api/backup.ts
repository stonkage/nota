import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import { clearSessionOn401 } from "@/lib/proxy";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

// Restore payloads can be large (images embedded as base64)
export const config = { api: { bodyParser: { sizeLimit: "50mb" } } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).end();

  const session = await getIronSession<SessionData>(req, res, SESSION_OPTIONS);
  if (!session.user || !session.token) return res.status(401).json({ error: "Not authenticated" });

  if (req.method === "GET") {
    const { include_trashed = "true", include_archived = "true" } = req.query;
    const params = new URLSearchParams({
      include_trashed: include_trashed as string,
      include_archived: include_archived as string,
    });
    const backendRes = await fetch(`${BACKEND_URL}/backup?${params}`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    await clearSessionOn401(session, backendRes);
    const data: unknown = await backendRes.json();
    res.setHeader("Content-Disposition", `attachment; filename="nota-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.status(backendRes.status).json(data);
  }

  // POST — restore
  const backendRes = await fetch(`${BACKEND_URL}/restore`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(req.body),
  });
  await clearSessionOn401(session, backendRes);
  const data: unknown = await backendRes.json();
  return res.status(backendRes.status).json(data);
}
