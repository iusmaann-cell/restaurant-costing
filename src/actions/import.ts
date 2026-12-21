"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { readSheet } from "@/lib/excel";
import { applyIngredients, applyPrices, planIngredients, planPrices, type ImportKind, type Preview } from "@/lib/import";

const MAX_ROWS = 5000;

async function load(formData: FormData) {
  const kind = String(formData.get("kind")) as ImportKind;
  if (kind !== "ingredients" && kind !== "prices") throw new Error("Choose what you are uploading");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("Choose a file to upload");
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw new Error("Upload an .xlsx or .csv file");
  const rows = await readSheet(await file.arrayBuffer(), file.name, kind === "ingredients" ? "Ingredients" : "Prices");
  if (rows.length === 0) throw new Error("The file has no data rows");
  if (rows.length > MAX_ROWS) throw new Error(`Too many rows (${rows.length}). Split the file into parts of ${MAX_ROWS}.`);
  const restaurantId = String(formData.get("restaurantId") ?? "") || undefined;
  return { kind, file, rows, restaurantId };
}

export async function previewImport(formData: FormData): Promise<{ error?: string; preview?: Preview }> {
  try {
    const { kind, rows, restaurantId } = await load(formData);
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
    const { kind, file, rows, restaurantId } = await load(formData);
    let result: { created: number; updated: number };
    if (kind === "ingredients") {
      const plan = await planIngredients(rows);
      if (plan.preview.counts.error) return { error: `Fix the ${plan.preview.counts.error} row(s) with errors first.` };
      result = await applyIngredients(plan.ops);
    } else {
      const plan = await planPrices(rows, restaurantId);
      if (plan.preview.counts.error) return { error: `Fix the ${plan.preview.counts.error} row(s) with errors first.` };
      result = await applyPrices(plan);
    }
    await db.importLog.create({ data: { kind, fileName: file.name, ...result } });
    revalidatePath("/", "layout");
    return result;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Import failed" };
  }
}
