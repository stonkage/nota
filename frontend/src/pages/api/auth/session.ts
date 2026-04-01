import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const session = await getIronSession<SessionData>(req, res, SESSION_OPTIONS);

  if (!session.user) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  // Strip tokens from client-facing response
  const { accessToken: _a, idToken: _i, ...safeUser } = session.user;
  return res.status(200).json({ user: safeUser });
}
