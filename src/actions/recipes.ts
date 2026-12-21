"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { dbError } from "@/lib/forms";
import { findCycle } from "@/lib/recipe-cost";
import { canConvert, conversionHint, isUnit, UNITS } from "@/lib/units";
import { checkLines, lineRows, lineSchema, ownerName } from "@/lib/recipe-lines";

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
  kind: z.enum(["item", "combo"]).default("item"),
  active: z.boolean(),
  restaurantIds: z.array(z.string()),
  modifierGroupIds: z.array(z.string()).default([]),
  lines: z.array(lineSchema).max(200),
});

type Result = { error?: string; id?: string };

export async function savePrepItem(id: string | null, input: unknown): Promise<Result> {
  await requireRole("manager");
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
    const usedIn = await db.recipeLine.findMany({ where: { componentPrepId: id }, include: { menuItem: true, prepItem: true, packagingMenuItem: true, modifierOption: { include: { group: true } } } });
    const broken = usedIn.find((l) => !canConvert(l.unit, d.yieldUnit, d));
    if (broken) {
      return { error: `${ownerName(broken)} uses this prep item in ${broken.unit}, which can't be converted to ${d.yieldUnit}. ${conversionHint(broken.unit, d.yieldUnit)}.` };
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
  await requireRole("manager");
  const parsed = menuSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { lines, restaurantIds, modifierGroupIds, ...d } = parsed.data;
  const lineErr = await checkLines(lines, true);
  if (lineErr) return { error: lineErr };
  if (id && lines.some((l) => l.menuId)) {
    // A combo can't include itself, directly or through another combo.
    const all = await db.menuItem.findMany({ include: { lines: true } });
    const graph = new Map(all.map((m) => [m.id, { name: m.name, lines: m.lines.map((l) => ({ prepId: l.componentMenuItemId })) }]));
    const cycle = findCycle(id, lines.map((l) => ({ prepId: l.menuId })), graph);
    if (cycle) return { error: `That would make a combo include itself: ${cycle.join(" → ")}` };
  }
  try {
    const saved = await db.$transaction(async (tx) => {
      const data = { ...d, code: d.code?.toUpperCase() ?? null };
      const m = id ? await tx.menuItem.update({ where: { id }, data }) : await tx.menuItem.create({ data });
      await tx.recipeLine.deleteMany({ where: { menuItemId: m.id } });
      if (lines.length) await tx.recipeLine.createMany({ data: lineRows(lines).map((l) => ({ ...l, menuItemId: m.id })) });
      await tx.menuItemRestaurant.deleteMany({ where: { menuItemId: m.id } });
      if (restaurantIds.length)
        await tx.menuItemRestaurant.createMany({ data: restaurantIds.map((restaurantId) => ({ menuItemId: m.id, restaurantId })) });
      await tx.menuItemModifierGroup.deleteMany({ where: { menuItemId: m.id } });
      if (modifierGroupIds.length)
        await tx.menuItemModifierGroup.createMany({ data: [...new Set(modifierGroupIds)].map((groupId) => ({ menuItemId: m.id, groupId })) });
      return m;
    });
    revalidatePath("/menu");
    return { id: saved.id };
  } catch (e) {
    return { error: dbError(e, "menu item") };
  }
}

export async function deletePrepItem(id: string): Promise<Result> {
  await requireRole("manager");
  const used = await db.recipeLine.findMany({
    where: { componentPrepId: id },
    include: { menuItem: true, prepItem: true, packagingMenuItem: true, modifierOption: { include: { group: true } } },
    take: 5,
  });
  if (used.length) {
    const names = used.map(ownerName).join(", ");
    return { error: `Can't delete: it is used in ${names}. Remove it from those recipes or mark it inactive.` };
  }
  await db.prepItem.delete({ where: { id } });
  revalidatePath("/prep-items");
  return {};
}

export async function deleteMenuItem(id: string): Promise<Result> {
  await requireRole("manager");
  const combos = await db.recipeLine.findMany({ where: { componentMenuItemId: id }, include: { menuItem: true }, take: 5 });
  if (combos.length) return { error: `Can't delete: it is part of ${combos.map(ownerName).join(", ")}. Remove it from those combos or mark it inactive.` };
  await db.menuItem.delete({ where: { id } });
  revalidatePath("/menu");
  return {};
}

/** Packaging used when this item goes out as takeaway or delivery. */
export async function saveMenuPackaging(menuItemId: string, input: unknown): Promise<Result> {
  await requireRole("manager");
  const parsed = z.array(lineSchema).max(50).safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const lineErr = await checkLines(parsed.data);
  if (lineErr) return { error: lineErr };
  await db.$transaction([
    db.recipeLine.deleteMany({ where: { packagingMenuItemId: menuItemId } }),
    db.recipeLine.createMany({ data: lineRows(parsed.data).map((l) => ({ ...l, packagingMenuItemId: menuItemId })) }),
  ]);
  revalidatePath(`/menu/${menuItemId}`);
  revalidatePath("/channels");
  return { id: menuItemId };
}
