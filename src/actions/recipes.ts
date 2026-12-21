"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { dbError } from "@/lib/forms";
import { findCycle } from "@/lib/recipe-cost";
import { canConvert, conversionHint, isUnit, UNITS } from "@/lib/units";
import { ingredientConversion } from "@/lib/costing";
import { ingredientInput } from "@/lib/prices";
import { prepConversion } from "@/lib/recipe-data";

const lineSchema = z.object({
  ingredientId: z.string().nullish(),
  prepId: z.string().nullish(),
  quantity: z.number().positive("Every quantity must be more than zero"),
  unit: z.string(),
  notes: z.string().max(200).nullish(),
});
export type LineInput = z.infer<typeof lineSchema>;

const text = (max = 200) => z.string().trim().max(max).transform((s) => (s === "" ? null : s)).nullish();

const prepSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  code: text(30),
  category: text(),
  yieldQty: z.number().positive("Batch yield must be more than zero"),
  yieldUnit: z.string().refine(isUnit, "Choose a yield unit"),
  density: z.number().min(0.01, "Density must be above 0").max(50).default(1),
  pieceQty: z.number().positive().nullish(),
  pieceUnit: z.string().nullish(),
  notes: text(1000),
  active: z.boolean(),
  lines: z.array(lineSchema).max(200),
});

const menuSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  code: text(30),
  category: text(),
  description: text(1000),
  targetFoodCostPct: z.number().min(1, "Target must be 1-100").max(100, "Target must be 1-100").nullable().default(null),
  active: z.boolean(),
  restaurantIds: z.array(z.string()),
  lines: z.array(lineSchema).max(200),
});

type Result = { error?: string; id?: string };

/** Checks every line points at a real component and uses a unit of the right kind. */
async function checkLines(lines: LineInput[]): Promise<string | null> {
  const ingIds = lines.flatMap((l) => (l.ingredientId ? [l.ingredientId] : []));
  const prepIds = lines.flatMap((l) => (l.prepId ? [l.prepId] : []));
  const [ings, preps] = await Promise.all([
    db.ingredient.findMany({ where: { id: { in: ingIds } } }),
    db.prepItem.findMany({ where: { id: { in: prepIds } } }),
  ]);
  const ingMap = new Map(ings.map((i) => [i.id, i]));
  const prepMap = new Map(preps.map((p) => [p.id, p]));
  for (const [n, l] of lines.entries()) {
    if (!!l.ingredientId === !!l.prepId) return `Line ${n + 1}: choose one ingredient or prep item`;
    const comp = l.ingredientId ? ingMap.get(l.ingredientId) : prepMap.get(l.prepId!);
    if (!comp) return `Line ${n + 1}: that ingredient or prep item no longer exists`;
    const baseUnit = "recipeUnit" in comp ? comp.recipeUnit : comp.yieldUnit;
    const conv = "recipeUnit" in comp ? ingredientConversion(ingredientInput(comp)) : prepConversion(comp);
    if (!isUnit(l.unit)) return `Line ${n + 1}: unknown unit "${l.unit}"`;
    if (!canConvert(l.unit, baseUnit, conv)) return `Line ${n + 1}: ${comp.name}: ${conversionHint(l.unit, baseUnit)}`;
  }
  return null;
}

const lineRows = (lines: LineInput[]) =>
  lines.map((l, i) => ({
    ingredientId: l.ingredientId || null,
    componentPrepId: l.prepId || null,
    quantity: l.quantity,
    unit: l.unit,
    notes: l.notes?.trim() || null,
    sortOrder: i,
  }));

export async function savePrepItem(id: string | null, input: unknown): Promise<Result> {
  const parsed = prepSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { lines, ...rest } = parsed.data;
  const d = { ...rest, pieceQty: rest.pieceQty ?? null, pieceUnit: rest.pieceQty ? (rest.pieceUnit ?? null) : null };
  if (d.pieceUnit && (!isUnit(d.pieceUnit) || UNITS[d.pieceUnit].dimension === "count")) return { error: "Piece size must be a weight or volume, e.g. 250 g" };
  const lineErr = await checkLines(lines);
  if (lineErr) return { error: lineErr };

  if (id) {
    const all = await db.prepItem.findMany({ include: { lines: true } });
    const graph = new Map(all.map((p) => [p.id, { name: p.name, lines: p.lines.map((l) => ({ prepId: l.componentPrepId })) }]));
    const cycle = findCycle(id, lines, graph);
    if (cycle) return { error: `That would make a circular recipe: ${cycle.join(" → ")}` };
    // Recipes that already use this prep item must still be convertible.
    const usedIn = await db.recipeLine.findMany({ where: { componentPrepId: id }, include: { menuItem: true, prepItem: true } });
    const broken = usedIn.find((l) => !canConvert(l.unit, d.yieldUnit, d));
    if (broken) {
      return { error: `${broken.menuItem?.name ?? broken.prepItem?.name} uses this prep item in ${broken.unit}, which can't be converted to ${d.yieldUnit}. ${conversionHint(broken.unit, d.yieldUnit)}.` };
    }
  }

  try {
    const saved = await db.$transaction(async (tx) => {
      const data = { ...d, code: d.code?.toUpperCase() ?? null };
      const p = id ? await tx.prepItem.update({ where: { id }, data }) : await tx.prepItem.create({ data });
      await tx.recipeLine.deleteMany({ where: { prepItemId: p.id } });
      if (lines.length) await tx.recipeLine.createMany({ data: lineRows(lines).map((l) => ({ ...l, prepItemId: p.id })) });
      return p;
    });
    revalidatePath("/prep-items");
    revalidatePath("/menu");
    return { id: saved.id };
  } catch (e) {
    return { error: dbError(e, "prep item") };
  }
}

export async function saveMenuItem(id: string | null, input: unknown): Promise<Result> {
  const parsed = menuSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { lines, restaurantIds, ...d } = parsed.data;
  const lineErr = await checkLines(lines);
  if (lineErr) return { error: lineErr };
  try {
    const saved = await db.$transaction(async (tx) => {
      const data = { ...d, code: d.code?.toUpperCase() ?? null };
      const m = id ? await tx.menuItem.update({ where: { id }, data }) : await tx.menuItem.create({ data });
      await tx.recipeLine.deleteMany({ where: { menuItemId: m.id } });
      if (lines.length) await tx.recipeLine.createMany({ data: lineRows(lines).map((l) => ({ ...l, menuItemId: m.id })) });
      await tx.menuItemRestaurant.deleteMany({ where: { menuItemId: m.id } });
      if (restaurantIds.length)
        await tx.menuItemRestaurant.createMany({ data: restaurantIds.map((restaurantId) => ({ menuItemId: m.id, restaurantId })) });
      return m;
    });
    revalidatePath("/menu");
    return { id: saved.id };
  } catch (e) {
    return { error: dbError(e, "menu item") };
  }
}

export async function deletePrepItem(id: string): Promise<Result> {
  const used = await db.recipeLine.findMany({
    where: { componentPrepId: id },
    include: { menuItem: true, prepItem: true },
    take: 5,
  });
  if (used.length) {
    const names = used.map((u) => u.menuItem?.name ?? u.prepItem?.name).join(", ");
    return { error: `Can't delete: it is used in ${names}. Remove it from those recipes or mark it inactive.` };
  }
  await db.prepItem.delete({ where: { id } });
  revalidatePath("/prep-items");
  return {};
}

export async function deleteMenuItem(id: string): Promise<Result> {
  await db.menuItem.delete({ where: { id } });
  revalidatePath("/menu");
  return {};
}
