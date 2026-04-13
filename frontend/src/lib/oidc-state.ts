/**
 * src/lib/oidc-state.ts — server-only
 *
 * HMAC-signed, self-expiring state tokens for the OIDC authorisation code flow.
 * Using HMAC-SHA256 over session-stored state avoids the SameSite=Strict cookie
 * problem (the provider redirect is a cross-site top-level navigation, so strict
 * cookies are not sent, but signed state is self-contained).
 */

import { createHmac, randomBytes } from "crypto";

const SECRET = process.env.NOTA_SESSION_SECRET ?? "dev-secret";
const TTL_SECONDS = 300; // 5 minutes

export function generateOidcState(): string {
  const nonce = randomBytes(16).toString("hex");
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ nonce, exp })).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyOidcState(state: string): boolean {
  const dot = state.lastIndexOf(".");
  if (dot < 0) return false;
  const payload = state.slice(0, dot);
  const sig = state.slice(dot + 1);
  const expected = createHmac("sha256", SECRET).update(payload).digest("hex");
  if (expected !== sig) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp?: number };
    return typeof parsed.exp === "number" && Math.floor(Date.now() / 1000) < parsed.exp;
  } catch {
    return false;
  }
}
