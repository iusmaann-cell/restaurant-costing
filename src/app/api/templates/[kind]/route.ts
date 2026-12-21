import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { addHelpSheet, addSheet, workbookResponse } from "@/lib/excel";
import { currentPrices } from "@/lib/prices";
import { UNIT_CODES } from "@/lib/units";

export const dynamic = "force-dynamic";

const UNIT_LIST = UNIT_CODES.join(", ");

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const wb = new ExcelJS.Workbook();
  const today = new Date().toISOString().slice(0, 10);

  if (kind === "ingredients") {
    addSheet(
      wb,
      "Ingredients",
      [
        { header: "Name*", key: "name", width: 28 },
        { header: "Code", key: "code", width: 12, note: "Optional. If given, rows are matched on code, so you can rename items." },
        { header: "Category", key: "category", width: 16 },
        { header: "Purchase Unit", key: "purchaseUnit", width: 15, note: "What you buy: Bag, Tin, Carton, kg..." },
        { header: "Pack Size*", key: "packSize", width: 11 },
        { header: "Pack Unit*", key: "packUnit", width: 11, note: `One of: ${UNIT_LIST}` },
        { header: "Recipe Unit*", key: "recipeUnit", width: 12, note: `Unit used in recipes. Same kind as Pack Unit. One of: ${UNIT_LIST}` },
        { header: "Yield %", key: "yieldPct", width: 9, note: "Usable share after cleaning/trimming. Blank = 100" },
        { header: "Notes", key: "notes", width: 30 },
      ],
      [],
    );
    addHelpSheet(wb, [
      "Ingredients upload",
      "Fill one row per ingredient on the Ingredients sheet. Columns with * are required. Replace the example rows.",
      "Existing ingredients are matched by Code (if given), otherwise by Name, and updated. New names are added.",
      `Units: ${UNIT_LIST}. Pack Unit and Recipe Unit must both be weight (mg, g, kg, lb, oz), both volume (ml, l, gal), or both count (pcs, dozen).`,
      "Example: a 25 kg bag of flour -> Purchase Unit = Bag, Pack Size = 25, Pack Unit = kg, Recipe Unit = g.",
      "Yield %: chicken that loses 30% in cleaning has Yield 70. The cost per usable gram is then higher than the raw price.",
      "Prices are uploaded separately with the Prices template, because each restaurant has its own prices.",
      "",
      "Examples (Name | Category | Purchase Unit | Pack Size | Pack Unit | Recipe Unit | Yield %):",
      "Chicken whole | Meat | kg | 1 | kg | g | 70",
      "Flour (Maida) | Dry goods | Bag | 25 | kg | g | 100",
      "Cooking oil | Oil | Tin | 16 | l | ml | 100",
      "Eggs | Dairy | Tray | 30 | pcs | pcs | 100",
    ]);
    return workbookResponse(wb, "ingredients-template.xlsx");
  }

  if (kind === "prices") {
    const url = new URL(req.url);
    const restaurantId = url.searchParams.get("restaurant");
    const restaurant = restaurantId ? await db.restaurant.findUnique({ where: { id: restaurantId } }) : null;
    const ingredients = await db.ingredient.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { name: "asc" }] });
    const prices = restaurant ? await currentPrices(restaurant.id) : new Map();
    addSheet(
      wb,
      "Prices",
      [
        { header: "Restaurant*", key: "restaurant", width: 22, note: "Restaurant name or code" },
        { header: "Ingredient*", key: "ingredient", width: 28, note: "Ingredient name (or put its code in Ingredient Code)" },
        { header: "Ingredient Code", key: "code", width: 14 },
        { header: "Purchase Unit", key: "unit", width: 18, note: "For reference only, not read on upload" },
        { header: "Current Price", key: "current", width: 13, note: "For reference only, not read on upload" },
        { header: "New Price*", key: "price", width: 12, note: "Price for ONE purchase unit. Leave blank to skip the row." },
        { header: "Effective Date", key: "date", width: 14, note: "YYYY-MM-DD or DD/MM/YYYY. Blank = today" },
        { header: "Supplier", key: "supplier", width: 18, note: "New suppliers are added automatically" },
        { header: "Notes", key: "notes", width: 24 },
      ],
      ingredients.map((i) => ({
        restaurant: restaurant ? restaurant.code ?? restaurant.name : "",
        ingredient: i.name,
        code: i.code ?? "",
        unit: `${i.purchaseUnit} of ${Number(i.packSize)} ${i.packUnit}`,
        current: prices.get(i.id)?.price ?? "",
        date: today,
      })),
    );
    addHelpSheet(wb, [
      "Prices upload",
      "Type the new price in the New Price column for anything that changed. Rows with a blank New Price are skipped.",
      "Every saved price is kept in history with its date. Prices equal to the current price are not saved again.",
      "Price is for ONE purchase unit as listed (for example one 25 kg bag), in the restaurant's currency.",
      "You can price several restaurants in one file: put each restaurant's name or code in the Restaurant column.",
    ]);
    const slug = restaurant ? `-${(restaurant.code ?? restaurant.name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : "";
    return workbookResponse(wb, `prices-template${slug}.xlsx`);
  }

  return new Response("Unknown template", { status: 404 });
}
