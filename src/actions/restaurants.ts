"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { dbError, decimal, firstError, optionalText, requiredText } from "@/lib/forms";
import type { FormState } from "./types";

const schema = z.object({
  name: requiredText,
  code: optionalText,
  city: optionalText,
  address: optionalText,
  currency: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().toUpperCase() : "PKR"), z.string().max(5)),
  gstPercent: decimal({ min: 0, max: 100, label: "GST %" }),
  targetFoodCostPct: decimal({ min: 1, max: 100, label: "Target food cost %" }),
  pricesIncludeGst: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  roundingStep: z.preprocess((v) => (v === "" || v == null ? 0 : v), decimal({ min: 0, max: 100000, label: "Round to" })),
  roundingMode: z.enum(["none", "nearest", "up", "ending9"]),
  active: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export async function saveRestaurant(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("owner");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const data = { ...parsed.data, code: parsed.data.code?.toUpperCase() ?? null };
  try {
    if (id) await db.restaurant.update({ where: { id }, data });
    else await db.restaurant.create({ data });
  } catch (e) {
    return { error: dbError(e, "restaurant") };
  }
  revalidatePath("/restaurants");
  redirect("/restaurants");
}
