// Signed-cookie sessions. Uses Web Crypto so it works in both middleware
// (edge) and server code (node).

export const SESSION_COOKIE = "rc_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export type Role = "owner" | "manager" | "pricer";
export type SessionData = { uid: string; role: Role; name: string; exp: number };

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET must be set (at least 16 characters)");
  return s;
}

function b64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): string {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createSessionToken(data: Omit<SessionData, "exp">): Promise<string> {
  const payload = b64url(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS }));
  return `${payload}.${await hmac(payload)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<SessionData | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = await hmac(payload);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const data = JSON.parse(fromB64url(payload)) as SessionData;
    if (!data.uid || !data.role || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

export const sessionMaxAge = MAX_AGE_SECONDS;

const RANK: Record<Role, number> = { pricer: 1, manager: 2, owner: 3 };
export const atLeast = (role: Role, min: Role) => RANK[role] >= RANK[min];

/** Pages a price-entry user may open. Everything else redirects to /prices. */
export function pricerMayOpen(path: string): boolean {
  if (path.startsWith("/prices") || path.startsWith("/import") || path.startsWith("/account")) return true;
  if (path.startsWith("/api/templates/prices")) return true;
  if (path.startsWith("/ingredients")) return !path.endsWith("/edit") && !path.endsWith("/new");
  return false;
}
