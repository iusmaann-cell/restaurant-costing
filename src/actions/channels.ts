"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { dbError } from "@/lib/forms";

const schema = z.object({
  name: z.string().trim().min(1, "Channel name is required").max(60),
  markupPct: z.number().min(0, "Markup can't be negative").max(200),
  commissionPct: z.number().min(0, "Commission can't be negative").max(90),
  usesPackaging: z.boolean(),
  active: z.boolean(),
  sortOrder: z.number().int().default(0),
});

export async function saveChannel(id: string | null, input: unknown): Promise<{ error?: string; ok?: string }> {
  await requireRole("manager");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  try {
    if (id) await db.channel.update({ where: { id }, data: parsed.data });
    else await db.channel.create({ data: parsed.data });
  } catch (e) {
    return { error: dbError(e, "channel") };
  }
  revalidatePath("/channels");
  return { ok: "Saved." };
}
