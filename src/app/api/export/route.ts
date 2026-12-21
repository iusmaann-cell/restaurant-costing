import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { addSheet, workbookResponse } from "@/lib/excel";
import { costFor, currentPrices } from "@/lib/prices";
import { packLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Ingredient catalog with current prices and unit costs, one sheet per restaurant. */
export async function GET() {
  const [ingredients, restaurants] = await Promise.all([
    db.ingredient.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
    db.restaurant.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const wb = new ExcelJS.Workbook();
  addSheet(
    wb,
    "Ingredients",
    [
      { header: "Name*", key: "name", width: 28 }, { header: "Code", key: "code", width: 12 }, { header: "Category", key: "category", width: 16 },
      { header: "Purchase Unit", key: "purchaseUnit", width: 14 }, { header: "Items per Pack", key: "packCount", width: 13 }, { header: "Pack Size*", key: "packSize", width: 11 }, { header: "Pack Unit*", key: "packUnit", width: 11 },
      { header: "Recipe Unit*", key: "recipeUnit", width: 12 }, { header: "Yield %", key: "yieldPct", width: 9 },
      { header: "Density", key: "density", width: 9 }, { header: "Piece Size", key: "pieceQty", width: 11 }, { header: "Piece Unit", key: "pieceUnit", width: 10 },
      { header: "Notes", key: "notes", width: 30 },
      { header: "Active", key: "active", width: 8 },
    ],
    ingredients.map((i) => ({
      ...i, packCount: Number(i.packCount), packSize: Number(i.packSize), yieldPct: Number(i.yieldPct), density: Number(i.density),
      pieceQty: i.pieceQty == null ? null : Number(i.pieceQty), active: i.active ? "Yes" : "No",
    })),
  );
  for (const r of restaurants) {
    const prices = await currentPrices(r.id);
    const ws = addSheet(
      wb,
      (r.code ?? r.name).replace(/[\\/?*[\]:]/g, " ").slice(0, 31),
      [
        { header: "Ingredient", key: "name", width: 28 }, { header: "Category", key: "category", width: 16 },
        { header: "Purchase Unit", key: "unit", width: 18 }, { header: `Price (${r.currency})`, key: "price", width: 13 },
        { header: "Effective Date", key: "date", width: 14 }, { header: "Supplier", key: "supplier", width: 18 },
        { header: "Recipe Unit", key: "recipeUnit", width: 11 }, { header: "Cost / Recipe Unit", key: "cpu", width: 17 },
        { header: "Cost / Usable Unit", key: "eff", width: 17 }, { header: "Change %", key: "change", width: 10 },
      ],
      ingredients.filter((i) => i.active).map((i) => {
        const p = prices.get(i.id);
        const c = costFor(p?.price, i);
        return {
          name: i.name, category: i.category, unit: packLabel(i),
          price: p?.price ?? null, date: p?.effectiveDate ?? null, supplier: p?.supplierName ?? null, recipeUnit: i.recipeUnit,
          cpu: c?.costPerRecipeUnit ?? null, eff: c?.effectiveCostPerRecipeUnit ?? null,
          change: p?.changePct != null ? Math.round(p.changePct * 10) / 10 : null,
        };
      }),
    );
    ws.getColumn("price").numFmt = "#,##0.00";
    ws.getColumn("date").numFmt = "yyyy-mm-dd";
    ws.getColumn("cpu").numFmt = "#,##0.0000";
    ws.getColumn("eff").numFmt = "#,##0.0000";
  }
  return workbookResponse(wb, `ingredients-export-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
