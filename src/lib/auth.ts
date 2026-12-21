import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";
import { atLeast, SESSION_COOKIE, verifySessionToken, type Role, type SessionData } from "./session";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const hash = await scrypt(pw, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && timingSafeEqual(expected, hash);
}

/** The env-var "admin" login is always an owner, so you can never lock yourself out. */
export const ADMIN_UID = "admin";

export async function getSession(): Promise<SessionData | null> {
  const s = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return null;
  if (s.uid === ADMIN_UID) return s;
  // Re-check the user on every request so deactivation and role changes apply at once.
  const u = await db.user.findUnique({ where: { id: s.uid } });
  if (!u || !u.active) return null;
  return { ...s, role: u.role as Role, name: u.name };
}

/** For server actions: throws when the user lacks the role. */
export async function requireRole(min: Role): Promise<SessionData> {
  const s = await getSession();
  if (!s) throw new Error("Please sign in again");
  if (!atLeast(s.role, min)) throw new Error("You don't have permission to do that");
  return s;
}

/** For pages: redirects instead of throwing. */
export async function pageRole(min: Role): Promise<SessionData> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!atLeast(s.role, min)) redirect("/");
  return s;
}

/** Restaurant ids the user may work with, or null for all (owners). */
export async function allowedRestaurantIds(s: SessionData | null): Promise<string[] | null> {
  if (!s) return [];
  if (s.role === "owner") return null;
  const rows = await db.userRestaurant.findMany({ where: { userId: s.uid } });
  return rows.map((r) => r.restaurantId);
}

export async function requireRestaurant(min: Role, restaurantId: string): Promise<SessionData> {
  const s = await requireRole(min);
  const allowed = await allowedRestaurantIds(s);
  if (allowed && !allowed.includes(restaurantId)) throw new Error("You don't have access to that restaurant");
  return s;
}

/** For API routes: true when the signed-in user has the role and may use the restaurant. */
export async function canUseRestaurant(min: Role, restaurantId: string): Promise<boolean> {
  const s = await getSession();
  if (!s || !atLeast(s.role, min)) return false;
  const allowed = await allowedRestaurantIds(s);
  return !allowed || allowed.includes(restaurantId);
}
