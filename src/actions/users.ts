"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ADMIN_UID, getSession, hashPassword, requireRole, verifyPassword } from "@/lib/auth";
import { dbError } from "@/lib/forms";

const userSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Username needs at least 2 characters")
    .max(40)
    .regex(/^[a-z0-9._-]+$/, "Username can use letters, numbers, dot, dash and underscore")
    .refine((u) => u !== ADMIN_UID, "\"admin\" is reserved for the main owner login"),
  name: z.string().trim().min(1, "Name is required").max(100),
  role: z.enum(["owner", "manager", "pricer"]),
  active: z.boolean(),
  password: z.string().max(200).optional(),
  restaurantIds: z.array(z.string()),
});

const MIN_PW = 8;

export async function saveUser(id: string | null, input: unknown): Promise<{ error?: string; ok?: string }> {
  await requireRole("owner");
  const parsed = userSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { password, restaurantIds, ...d } = parsed.data;
  if (!id && !password) return { error: "Set a password for the new user" };
  if (password && password.length < MIN_PW) return { error: `Passwords need at least ${MIN_PW} characters` };
  if (d.role !== "owner" && restaurantIds.length === 0) return { error: "Tick at least one restaurant this user works with" };
  try {
    await db.$transaction(async (tx) => {
      const data = { ...d, ...(password ? { passwordHash: await hashPassword(password) } : {}) };
      const u = id ? await tx.user.update({ where: { id }, data }) : await tx.user.create({ data: { ...data, passwordHash: data.passwordHash! } });
      await tx.userRestaurant.deleteMany({ where: { userId: u.id } });
      if (d.role !== "owner") await tx.userRestaurant.createMany({ data: restaurantIds.map((restaurantId) => ({ userId: u.id, restaurantId })) });
    });
  } catch (e) {
    return { error: dbError(e, "user") };
  }
  revalidatePath("/users");
  return { ok: id ? "Saved." : `Added ${d.name}.` };
}

export async function changeOwnPassword(_prev: { error?: string; ok?: string } | undefined, formData: FormData) {
  const s = await getSession();
  if (!s) return { error: "Please sign in again" };
  if (s.uid === ADMIN_UID) return { error: "The admin password is set in Railway (ADMIN_PASSWORD). Change it there." };
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  if (next.length < MIN_PW) return { error: `Passwords need at least ${MIN_PW} characters` };
  if (next !== String(formData.get("confirm") ?? "")) return { error: "The new passwords don't match" };
  const u = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  if (!(await verifyPassword(current, u.passwordHash))) return { error: "Your current password is wrong" };
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(next) } });
  return { ok: "Password changed." };
}
