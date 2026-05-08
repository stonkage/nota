import type { IronSession } from "iron-session";
import type { SessionData } from "./auth";

/**
 * Destroy the local iron-session if the backend rejected the JWT (401).
 * Prevents the stale-cookie + expired-JWT scenario where the user looks
 * logged in but every API call returns empty.
 */
export async function clearSessionOn401(
  session: IronSession<SessionData>,
  backendRes: Response,
): Promise<void> {
  if (backendRes.status === 401) {
    await session.destroy();
  }
}
