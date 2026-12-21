"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { dbError } from "@/lib/forms";
import { checkLines, lineRows, lineSchema } from "@/lib/recipe-lines";
import { requireRole } from "@/lib/auth";

const schema = z.object({
  name: z.string().trim().min(1, "Group name is required").max(100),
  minSelect: z.number().int().min(0).max(50),
  maxSelect: z.number().int().min(1, "Max choices must be at least 1").max(50),
  options: z
    .array(
      z.object({
        id: z.string().nullish(),
        name: z.string().trim().min(1, "Every option needs a name").max(100),
        priceDelta: z.number().min(-1_000_000).max(1_000_000),
        lines: z.array(lineSchema).max(100),
      }),
    )
    .min(1, "Add at least one option"),
});

export async function saveModifierGroup(id: string | null, input: unknown): Promise<{ error?: string; id?: string; optionIds?: string[] }> {
  await requireRole("manager");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const d = parsed.data;
  if (d.minSelect > d.maxSelect) return { error: "Min choices can't be more than max choices" };
  const names = d.options.map((o) => o.name.toLowerCase());
  if (new Set(names).size !== names.length) return { error: "Two options have the same name" };
  for (const o of d.options) {
    const err = await checkLines(o.lines);
    if (err) return { error: `${o.name}: ${err}` };
  }
  try {
    const group = await db.$transaction(async (tx) => {
      const g = id
        ? await tx.modifierGroup.update({ where: { id }, data: { name: d.name, minSelect: d.minSelect, maxSelect: d.maxSelect } })
        : await tx.modifierGroup.create({ data: { name: d.name, minSelect: d.minSelect, maxSelect: d.maxSelect } });
      const keep = d.options.flatMap((o) => (o.id ? [o.id] : []));
      await tx.modifierOption.deleteMany({ where: { groupId: g.id, id: { notIn: keep } } });
      // Free up names first so renames between options don't collide.
      for (const o of d.options) if (o.id) await tx.modifierOption.update({ where: { id: o.id }, data: { name: `__tmp_${o.id}` } });
      const optionIds: string[] = [];
      for (const [i, o] of d.options.entries()) {
        const data = { name: o.name, priceDelta: o.priceDelta, sortOrder: i };
        const opt = o.id ? await tx.modifierOption.update({ where: { id: o.id }, data }) : await tx.modifierOption.create({ data: { ...data, groupId: g.id } });
        optionIds.push(opt.id);
        await tx.recipeLine.deleteMany({ where: { modifierOptionId: opt.id } });
        if (o.lines.length) await tx.recipeLine.createMany({ data: lineRows(o.lines).map((l) => ({ ...l, modifierOptionId: opt.id })) });
      }
      return { g, optionIds };
    });
    revalidatePath("/modifiers");
    revalidatePath("/menu");
    return { id: group.g.id, optionIds: group.optionIds };
  } catch (e) {
    return { error: dbError(e, "choice group") };
  }
}

export async function deleteModifierGroup(id: string): Promise<{ error?: string }> {
  await requireRole("manager");
  await db.modifierGroup.delete({ where: { id } });
  revalidatePath("/modifiers");
  return {};
}
