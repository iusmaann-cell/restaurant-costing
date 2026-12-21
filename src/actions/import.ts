"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { allowedRestaurantIds, requireRole } from "@/lib/auth";
import { readSheet, readWorkbook, type RawRow } from "@/lib/excel";
import { applyIngredients, applyPrices, planIngredients, planPrices, type ImportKind, type Preview } from "@/lib/import";
import { applyRecipes, planRecipes } from "@/lib/import-recipes";
import { applyMenuPrices, planMenuPrices } from "@/lib/import-menu-prices";

const MAX_ROWS = 5000;

async function load(formData: FormData) {
  const kind = String(formData.get("kind")) as ImportKind;
  if (!["ingredients", "prices", "recipes", "menu-prices"].includes(kind)) throw new Error("Choose what you are uploading");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("Choose a file to upload");
  const restaurantId = String(formData.get("restaurantId") ?? "") || undefined;
  // Price-entry users may upload ingredient prices only; everything else needs a manager.
  const session = await requireRole(kind === "prices" ? "pricer" : "manager");
  const allowed = await allowedRestaurantIds(session);
  if (allowed && restaurantId && !allowed.includes(restaurantId)) throw new Error("You don't have access to that restaurant");
  if (kind === "recipes") {
    if (!/\.xlsx$/i.test(file.name)) throw new Error("Upload the recipes template as an .xlsx file");
    const sheets = await readWorkbook(await file.arrayBuffer(), file.name);
    const total = [...sheets.values()].reduce((s, r) => s + r.length, 0);
    if (total > MAX_ROWS * 3) throw new Error("The file is too large. Split it into smaller parts.");
    return { kind, file, sheets, rows: [] as RawRow[], restaurantId, allowed };
  }
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw new Error("Upload an .xlsx or .csv file");
  const rows = await readSheet(await file.arrayBuffer(), file.name, kind === "ingredients" ? "Ingredients" : kind === "prices" ? "Prices" : "Menu Prices");
  if (rows.length === 0) throw new Error("The file has no data rows");
  if (rows.length > MAX_ROWS) throw new Error(`Too many rows (${rows.length}). Split the file into parts of ${MAX_ROWS}.`);
  return { kind, file, rows, sheets: null, restaurantId, allowed };
}

export async function previewImport(formData: FormData): Promise<{ error?: string; preview?: Preview }> {
  try {
    const { kind, rows, sheets, restaurantId } = await load(formData);
    if (kind === "recipes") return { preview: (await planRecipes(sheets!)).preview };
    if (kind === "menu-prices") return { preview: (await planMenuPrices(rows, restaurantId)).preview };
    const plan = kind === "ingredients" ? await planIngredients(rows) : await planPrices(rows, restaurantId);
    return { preview: plan.preview };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not read the file" };
  }
}

/**
 * Re-reads and re-validates the same file on the server before saving, so the
 * data saved is exactly what was checked, never something edited client-side.
 */
export async function commitImport(formData: FormData): Promise<{ error?: string; created?: number; updated?: number }> {
  try {
    const { kind, file, rows, sheets, restaurantId, allowed } = await load(formData);
    let result: { created: number; updated: number };
    const fail = (n: number) => ({ error: `Fix the ${n} row(s) with errors first.` });
    if (kind === "ingredients") {
      const plan = await planIngredients(rows);
      if (plan.preview.counts.error) return fail(plan.preview.counts.error);
      result = await applyIngredients(plan.ops);
    } else if (kind === "prices") {
      const plan = await planPrices(rows, restaurantId);
      if (plan.preview.counts.error) return fail(plan.preview.counts.error);
      if (allowed && plan.ops.some((o) => !allowed.includes(o.restaurantId))) return { error: "The file has prices for a restaurant you don't have access to" };
      result = await applyPrices(plan);
    } else if (kind === "menu-prices") {
      const plan = await planMenuPrices(rows, restaurantId);
      if (plan.preview.counts.error) return fail(plan.preview.counts.error);
      if (allowed && [...plan.byRestaurant.keys()].some((id) => !allowed.includes(id))) return { error: "The file has prices for a restaurant you don't have access to" };
      result = await applyMenuPrices(plan);
    } else {
      const plan = await planRecipes(sheets!);
      if (plan.preview.counts.error) return fail(plan.preview.counts.error);
      result = await applyRecipes(plan);
    }
    await db.importLog.create({ data: { kind, fileName: file.name, ...result } });
    revalidatePath("/", "layout");
    return result;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Import failed" };
  }
}
