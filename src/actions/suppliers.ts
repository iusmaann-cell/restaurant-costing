"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { dbError, firstError, optionalText, requiredText } from "@/lib/forms";
import type { FormState } from "./types";

const schema = z.object({
  name: requiredText,
  phone: optionalText,
  notes: optionalText,
  active: z.preprocess((v) => v === undefined || v === "on" || v === "true", z.boolean()),
});

export async function saveSupplier(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("manager");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const data = { ...parsed.data, phone: parsed.data.phone ?? null, notes: parsed.data.notes ?? null };
  try {
    if (id) await db.supplier.update({ where: { id }, data });
    else await db.supplier.create({ data });
  } catch (e) {
    return { error: dbError(e, "supplier") };
  }
  revalidatePath("/suppliers");
  return { ok: id ? "Saved." : `Added ${data.name}.` };
}
