import type { NextApiRequest, NextApiResponse } from "next";
import { forwardWithApiToken } from "@/lib/apiToken";

/* GET /api/v1/items — the notes this API token may see. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  return forwardWithApiToken(req, res, "/items", "GET");
}
