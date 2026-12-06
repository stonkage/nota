import type { NextApiRequest, NextApiResponse } from "next";
import { forwardWithApiToken } from "@/lib/apiToken";
import { isPositiveInt } from "@/lib/validate";

/* PUT (or PATCH) /api/v1/items/{id} — update a note the token was made for (when it can edit).
   Fields left out are unchanged; checklist_items, when sent, replaces the whole list. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "PUT" && req.method !== "PATCH") return res.status(405).end();
  const { id } = req.query;
  if (!isPositiveInt(id)) return res.status(400).json({ error: "Invalid item ID" });
  return forwardWithApiToken(req, res, `/items/${id}`, "PUT");
}
