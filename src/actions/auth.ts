"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ADMIN_UID, verifyPassword } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE, sessionMaxAge, type Role } from "@/lib/session";

export async function login(_prev: { error?: string } | undefined, formData: FormData) {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  let session: { uid: string; role: Role; name: string } | null = null;

  if (username === ADMIN_UID || username === "") {
    const expected = process.env.ADMIN_PASSWORD;
    if (expected && password === expected) session = { uid: ADMIN_UID, role: "owner", name: "Admin" };
  } else {
    const u = await db.user.findUnique({ where: { username } });
    if (u?.active && (await verifyPassword(password, u.passwordHash))) session = { uid: u.id, role: u.role as Role, name: u.name };
  }
  if (!session) return { error: "Wrong username or password." };
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: sessionMaxAge,
    path: "/",
  });
  redirect(session.role === "pricer" ? "/prices" : "/");
}

export async function logout() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { maxAge: 0, path: "/" });
  redirect("/login");
}
