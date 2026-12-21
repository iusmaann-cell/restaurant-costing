"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRestaurant, requireRole } from "@/lib/auth";
import { dbError, decimal, firstError, optionalText } from "@/lib/forms";
import { ingredientSchema } from "@/lib/ingredient-schema";
import { toDateOnly } from "@/lib/prices";
import type { FormState } from "./types";

export async function saveIngredient(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("manager");
  const raw = Object.fromEntries(formData);
  const parsed = ingredientSchema.safeParse(raw);
  if (!parsed.success) return { error: firstError(parsed.error) };
  const d = parsed.data;
  const data = {
    ...d,
    code: d.code?.toUpperCase() ?? null,
    category: d.category ?? null,
    notes: d.notes ?? null,
    pieceQty: d.pieceQty ?? null,
    pieceUnit: d.pieceUnit ?? null,
    active: id ? raw.active === "on" : true,
  };
  let savedId = id;
  try {
    if (id) await db.ingredient.update({ where: { id }, data });
    else savedId = (await db.ingredient.create({ data })).id;
  } catch (e) {
    return { error: dbError(e, "ingredient") };
  }
  revalidatePath("/ingredients");
  redirect(`/ingredients/${savedId}`);
}

const priceSchema = z.object({
  restaurantId: z.string().min(1, "Choose a restaurant"),
  ingredientId: z.string().min(1),
  price: decimal({ min: 0, label: "Price" }),
  effectiveDate: optionalText,
  supplierId: optionalText,
  notes: optionalText,
});

export async function addPrice(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = priceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const p = parsed.data;
  await requireRestaurant("pricer", p.restaurantId);
  let effectiveDate: Date;
  try {
    effectiveDate = toDateOnly(p.effectiveDate);
  } catch {
    return { error: "Invalid date" };
  }
  await db.ingredientPrice.create({
    data: {
      restaurantId: p.restaurantId,
      ingredientId: p.ingredientId,
      price: p.price,
      effectiveDate,
      supplierId: p.supplierId ?? null,
      notes: p.notes ?? null,
    },
  });
  revalidatePath(`/ingredients/${p.ingredientId}`);
  revalidatePath("/prices");
  return { ok: "Price saved." };
}

export async function deletePrice(priceId: string) {
  const existing = await db.ingredientPrice.findUniqueOrThrow({ where: { id: priceId } });
  await requireRestaurant("manager", existing.restaurantId);
  const p = await db.ingredientPrice.delete({ where: { id: priceId } });
  revalidatePath(`/ingredients/${p.ingredientId}`);
  revalidatePath("/prices");
}

export type BulkPriceRow = { ingredientId: string; price: number; supplierId?: string | null };

export async function saveBulkPrices(input: {
  restaurantId: string;
  effectiveDate: string;
  rows: BulkPriceRow[];
}): Promise<{ error?: string; saved?: number }> {
  if (!input.restaurantId) return { error: "Choose a restaurant" };
  await requireRestaurant("pricer", input.restaurantId);
  let effectiveDate: Date;
  try {
    effectiveDate = toDateOnly(input.effectiveDate);
  } catch {
    return { error: "Invalid date" };
  }
  const rows = input.rows.filter((r) => Number.isFinite(r.price) && r.price >= 0);
  if (rows.length === 0) return { error: "No prices to save" };
  await db.ingredientPrice.createMany({
    data: rows.map((r) => ({
      restaurantId: input.restaurantId,
      ingredientId: r.ingredientId,
      price: r.price,
      effectiveDate,
      supplierId: r.supplierId || null,
    })),
  });
  revalidatePath("/prices");
  revalidatePath("/ingredients");
  return { saved: rows.length };
}
