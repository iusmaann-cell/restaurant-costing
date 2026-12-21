"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRestaurant } from "@/lib/auth";
import { pick, readSheet, str, toNumber } from "@/lib/excel";
import { toDateOnly } from "@/lib/prices";

export async function uploadSales(_prev: { error?: string; ok?: string; periodId?: string } | undefined, formData: FormData) {
  const restaurantId = String(formData.get("restaurantId") ?? "");
  try {
    await requireRestaurant("manager", restaurantId);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Give the period a name, e.g. November 2026" };
  let start: Date, end: Date;
  try {
    start = toDateOnly(String(formData.get("startDate") ?? ""));
    end = toDateOnly(String(formData.get("endDate") ?? ""));
  } catch {
    return { error: "Enter valid start and end dates" };
  }
  if (end < start) return { error: "The end date is before the start date" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose the sales file" };
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { error: "Upload an .xlsx or .csv file" };
  const rows = await readSheet(await file.arrayBuffer(), file.name, "Sales");
  if (rows.length === 0) return { error: "The file has no rows" };
  if (rows.length > 5000) return { error: "Too many rows" };

  const items = await db.menuItem.findMany({ select: { id: true, name: true, code: true } });
  const byCode = new Map(items.filter((i) => i.code).map((i) => [i.code!.toLowerCase(), i.id]));
  const byName = new Map(items.map((i) => [i.name.toLowerCase(), i.id]));
  const qty = new Map<string, number>();
  const problems: string[] = [];
  for (const r of rows) {
    const nm = str(pick(r.values, "Menu Item", "Item", "Name", "Product"));
    const code = str(pick(r.values, "Code"));
    const q = toNumber(pick(r.values, "Qty Sold", "Quantity", "Qty", "Sold"));
    if (!nm && !code) continue;
    if (q === undefined || q === 0) continue;
    if (!Number.isFinite(q) || q < 0) {
      problems.push(`Row ${r.rowNumber}: quantity must be a positive number`);
      continue;
    }
    const id = (code && byCode.get(code.toLowerCase())) || (nm && byName.get(nm.toLowerCase()));
    if (!id) {
      problems.push(`Row ${r.rowNumber}: "${nm ?? code}" is not a menu item`);
      continue;
    }
    qty.set(id, (qty.get(id) ?? 0) + q);
  }
  if (problems.length) return { error: `${problems.length} row(s) need fixing: ${problems.slice(0, 8).join("; ")}${problems.length > 8 ? "; …" : ""}` };
  if (qty.size === 0) return { error: "No quantities found. Fill the Qty Sold column." };

  const period = await db.salesPeriod.create({
    data: { restaurantId, name, startDate: start, endDate: end, lines: { createMany: { data: [...qty].map(([menuItemId, quantity]) => ({ menuItemId, quantity })) } } },
  });
  revalidatePath("/menu-engineering");
  return { ok: `Saved ${qty.size} items for ${name}.`, periodId: period.id };
}

export async function deleteSalesPeriod(id: string) {
  const p = await db.salesPeriod.findUniqueOrThrow({ where: { id } });
  await requireRestaurant("manager", p.restaurantId);
  await db.salesPeriod.delete({ where: { id } });
  revalidatePath("/menu-engineering");
}
