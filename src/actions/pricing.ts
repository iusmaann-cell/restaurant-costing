"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRestaurant, requireRole } from "@/lib/auth";
import { createPriceDecisions } from "@/lib/pricing-data";

const saveSchema = z.object({
  restaurantId: z.string().min(1),
  effectiveDate: z.string().min(1),
  rows: z
    .array(z.object({ menuItemId: z.string().min(1), price: z.number().positive("Prices must be above zero").max(10_000_000), note: z.string().max(300).nullish() }))
    .min(1, "No prices to save"),
});

export async function saveMenuPrices(input: unknown): Promise<{ error?: string; saved?: number }> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  await requireRestaurant("manager", parsed.data.restaurantId);
  const restaurant = await db.restaurant.findUnique({ where: { id: parsed.data.restaurantId } });
  if (!restaurant) return { error: "Restaurant not found" };
  try {
    const saved = await createPriceDecisions(restaurant, parsed.data.rows, parsed.data.effectiveDate, "manual");
    revalidatePath("/pricing");
    revalidatePath("/menu");
    revalidatePath("/");
    return { saved };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save prices" };
  }
}

export async function deleteMenuPrice(id: string) {
  const existing = await db.menuPrice.findUniqueOrThrow({ where: { id } });
  await requireRestaurant("manager", existing.restaurantId);
  const p = await db.menuPrice.delete({ where: { id } });
  revalidatePath(`/menu/${p.menuItemId}`);
  revalidatePath("/pricing");
}

const targetsSchema = z.object({
  restaurantId: z.string().min(1),
  targets: z.array(z.object({ category: z.string().min(1), pct: z.number().min(1).max(100).nullable() })),
});

export async function saveCategoryTargets(input: unknown): Promise<{ error?: string; ok?: boolean }> {
  await requireRole("owner");
  const parsed = targetsSchema.safeParse(input);
  if (!parsed.success) return { error: "Targets must be between 1 and 100" };
  const { restaurantId, targets } = parsed.data;
  await db.$transaction([
    db.categoryTarget.deleteMany({ where: { restaurantId } }),
    db.categoryTarget.createMany({
      data: targets.filter((t) => t.pct != null).map((t) => ({ restaurantId, category: t.category, targetFoodCostPct: t.pct! })),
    }),
  ]);
  revalidatePath("/pricing");
  revalidatePath(`/restaurants/${restaurantId}`);
  return { ok: true };
}
