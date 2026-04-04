import type { NextApiRequest, NextApiResponse } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData, SessionUser } from "@/lib/auth";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://fastapi-app:8000";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();

  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password required" });
  }

  let backendRes: Response;
  try {
    backendRes = await fetch(`${BACKEND_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    return res.status(502).json({ error: "Backend unavailable" });
  }

  if (!backendRes.ok) {
    const text = await backendRes.text();
    let detail: string | undefined;
    try { detail = (JSON.parse(text) as { detail?: string }).detail; } catch { /* not json */ }
    return res.status(backendRes.status).json({ error: detail ?? "Login failed" });
  }

  const data = (await backendRes.json()) as {
    access_token: string;
    session_lifetime_days?: number;
    user: { sub: string; username: string; email: string | null; role: string };
  };

  const lifetimeDays = data.session_lifetime_days ?? 30;
  const sessionOptions = {
    ...SESSION_OPTIONS,
    cookieOptions: {
      ...SESSION_OPTIONS.cookieOptions,
      maxAge: lifetimeDays * 24 * 60 * 60,
    },
  };

  const session = await getIronSession<SessionData>(req, res, sessionOptions);
  const user: SessionUser = {
    sub: data.user.sub,
    username: data.user.username,
    email: data.user.email,
    role: data.user.role,
  };
  session.user = user;
  session.token = data.access_token;
  await (session as unknown as { save: () => Promise<void> }).save();

  return res.status(200).json({ user });
}
