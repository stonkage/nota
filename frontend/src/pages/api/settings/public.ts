import type { NextApiRequest, NextApiResponse } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  try {
    const r = await fetch(`${BACKEND_URL}/settings/public`);
    const data: unknown = await r.json();
    return res.status(r.status).json(data);
  } catch {
    return res.status(502).json({ grocery_categories: [] });
  }
}
