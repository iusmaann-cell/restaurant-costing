import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { canUseRestaurant } from "@/lib/auth";
import { addHelpSheet, addSheet, workbookResponse } from "@/lib/excel";
import { currentPrices } from "@/lib/prices";
import { UNIT_CODES } from "@/lib/units";
import { packLabel } from "@/lib/format";
import { loadPricing } from "@/lib/pricing-data";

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
        { header: "Items per Pack", key: "packCount", width: 13, note: "How many items are in one purchase unit, e.g. 10 packets in a carton. Blank = 1" },
        { header: "Pack Size*", key: "packSize", width: 11, note: "Size of EACH item, e.g. 1.5 for 1.5 kg packets" },
        { header: "Pack Unit*", key: "packUnit", width: 11, note: `One of: ${UNIT_LIST}` },
        { header: "Recipe Unit*", key: "recipeUnit", width: 12, note: `Unit used in recipes. One of: ${UNIT_LIST}` },
        { header: "Yield %", key: "yieldPct", width: 9, note: "Usable share after cleaning/trimming. Blank = 100" },
        { header: "Density", key: "density", width: 9, note: "Grams per ml, to convert weight and volume. Blank = 1 (water). Oil about 0.92" },
        { header: "Piece Size", key: "pieceQty", width: 11, note: "What ONE piece (pcs) equals, e.g. 150. Only needed to convert pieces to weight or volume" },
        { header: "Piece Unit", key: "pieceUnit", width: 10, note: "Unit of Piece Size, e.g. g" },
        { header: "Notes", key: "notes", width: 30 },
      ],
      [],
    );
    addHelpSheet(wb, [
      "Ingredients upload",
      "Fill one row per ingredient on the Ingredients sheet. Columns with * are required. Replace the example rows.",
      "Existing ingredients are matched by Code (if given), otherwise by Name, and updated. New names are added.",
      `Units: ${UNIT_LIST}.`,
      "Example: a 25 kg bag of flour -> Purchase Unit = Bag, Items per Pack = 1, Pack Size = 25, Pack Unit = kg, Recipe Unit = g.",
      "Example: a carton of 10 packets of 1.5 kg used by ml -> Carton, 10, 1.5, kg, Recipe Unit = ml, Density = g per ml (blank = 1).",
      "Weight and volume convert with Density. Pieces convert with Piece Size; for packs of several items, one piece is one item unless you set Piece Size.",
      "Yield %: chicken that loses 30% in cleaning has Yield 70. The cost per usable gram is then higher than the raw price.",
      "Prices are uploaded separately with the Prices template, because each restaurant has its own prices.",
      "",
      "Examples (Name | Category | Purchase Unit | Items per Pack | Pack Size | Pack Unit | Recipe Unit | Yield % | Density | Piece Size | Piece Unit):",
      "Chicken whole | Meat | kg | 1 | 1 | kg | g | 70 | | |",
      "Chicken leg piece | Meat | kg | 1 | 1 | kg | pcs | 100 | | 150 | g",
      "Flour (Maida) | Dry goods | Bag | 1 | 25 | kg | g | 100 | | |",
      "Cooking oil | Oil | Carton | 10 | 1.5 | kg | ml | 100 | 0.92 | |",
      "Eggs | Dairy | Tray | 1 | 30 | pcs | pcs | 100 | | |",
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
        unit: packLabel(i),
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

  if (kind === "recipes") {
    const filled = new URL(req.url).searchParams.get("filled") === "1";
    const [preps, menus, restaurantCount] = await Promise.all([
      filled ? db.prepItem.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }], include: { lines: { orderBy: { sortOrder: "asc" }, include: { ingredient: true, componentPrep: true } } } }) : [],
      filled ? db.menuItem.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }], include: { restaurants: { include: { restaurant: true } }, lines: { orderBy: { sortOrder: "asc" }, include: { ingredient: true, componentPrep: true } } } }) : [],
      db.restaurant.count({ where: { active: true } }),
    ]);
    addSheet(
      wb,
      "Prep Items",
      [
        { header: "Name*", key: "name", width: 28 },
        { header: "Code", key: "code", width: 12 },
        { header: "Category", key: "category", width: 16 },
        { header: "Yield Qty*", key: "yieldQty", width: 11, note: "How much ONE batch makes" },
        { header: "Yield Unit*", key: "yieldUnit", width: 11, note: `One of: ${UNIT_LIST}` },
        { header: "Density", key: "density", width: 9, note: "Optional. Grams per ml. Blank = 1" },
        { header: "Piece Size", key: "pieceQty", width: 11, note: "Optional. What one piece of this prep equals, e.g. 250" },
        { header: "Piece Unit", key: "pieceUnit", width: 10, note: "Unit of Piece Size, e.g. g" },
        { header: "Notes", key: "notes", width: 36 },
      ],
      preps.map((p) => ({
        name: p.name, code: p.code, category: p.category, yieldQty: Number(p.yieldQty), yieldUnit: p.yieldUnit, notes: p.notes,
        density: Number(p.density) === 1 ? null : Number(p.density), pieceQty: p.pieceQty == null ? null : Number(p.pieceQty), pieceUnit: p.pieceUnit,
      })),
    );
    addSheet(
      wb,
      "Menu Items",
      [
        { header: "Name*", key: "name", width: 30 },
        { header: "Code", key: "code", width: 12 },
        { header: "Category", key: "category", width: 16 },
        { header: "Restaurants", key: "restaurants", width: 26, note: "Restaurant names or codes separated by commas, or All. Blank = All for new items, unchanged for existing ones" },
        { header: "Description", key: "description", width: 36 },
      ],
      menus.map((m) => ({
        name: m.name, code: m.code, category: m.category, description: m.description,
        restaurants: m.restaurants.length === restaurantCount ? "All" : m.restaurants.map((r) => r.restaurant.code ?? r.restaurant.name).join(", "),
      })),
    );
    type L = { ingredient: { name: string } | null; componentPrep: { name: string } | null; quantity: unknown; unit: string; notes: string | null };
    const recipeRow = (item: string, type: string, l: L) => ({
      item, type, component: l.ingredient?.name ?? l.componentPrep?.name, componentType: l.ingredient ? "Ingredient" : "Prep",
      quantity: Number(l.quantity), unit: l.unit, notes: l.notes,
    });
    addSheet(
      wb,
      "Recipes",
      [
        { header: "Item*", key: "item", width: 30, note: "Menu item or prep item name" },
        { header: "Item Type", key: "type", width: 10, note: "Menu or Prep. Only needed if a name is used for both" },
        { header: "Component*", key: "component", width: 28, note: "Ingredient or prep item used" },
        { header: "Component Type", key: "componentType", width: 15, note: "Ingredient or Prep. Only needed if a name is used for both" },
        { header: "Quantity*", key: "quantity", width: 10 },
        { header: "Unit*", key: "unit", width: 8, note: `One of: ${UNIT_LIST}` },
        { header: "Notes", key: "notes", width: 24 },
      ],
      [
        ...preps.flatMap((p) => p.lines.map((l) => recipeRow(p.name, "Prep", l))),
        ...menus.flatMap((m) => m.lines.map((l) => recipeRow(m.name, "Menu", l))),
      ],
    );
    addHelpSheet(wb, [
      "Menu and recipes upload",
      "Prep Items: sub-recipes made in batches (gravy, sauce, dough, marinade). Yield = how much one batch makes, e.g. 5 kg.",
      "Menu Items: what you sell. Restaurants column: names or codes separated by commas, or All.",
      "Recipes: one row per ingredient line. Item = the menu item or prep item; Component = the ingredient or prep item it uses.",
      "Menu item quantities are for ONE serving. Prep item quantities are for ONE batch.",
      "Every item that appears on the Recipes sheet gets its recipe REPLACED by the rows in this file. Items not listed keep their recipe.",
      "Prep items can use other prep items. Ingredients must already exist (upload them with the ingredients template first).",
      `Units: ${UNIT_LIST}. Weight and volume convert with the item's density; pieces need the item's piece size.`,
      "Items are matched by Code if given, otherwise by Name. Existing ones are updated, new ones are added.",
      "",
      "Example:",
      "Prep Items: Karahi gravy | Gravy | 5 | kg",
      "Menu Items: Chicken karahi (half) | KAR-H | Karahi | All",
      "Recipes: Karahi gravy | Prep | Tomato | Ingredient | 3 | kg",
      "Recipes: Karahi gravy | Prep | Cooking oil | Ingredient | 800 | ml",
      "Recipes: Chicken karahi (half) | Menu | Chicken whole | Ingredient | 600 | g",
      "Recipes: Chicken karahi (half) | Menu | Karahi gravy | Prep | 250 | g",
    ]);
    return workbookResponse(wb, filled ? `recipes-${today}.xlsx` : "recipes-template.xlsx");
  }

  if (kind === "sales") {
    const restaurantId = new URL(req.url).searchParams.get("restaurant");
    const items = await db.menuItem.findMany({
      where: { active: true, ...(restaurantId ? { restaurants: { some: { restaurantId } } } : {}) },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    });
    addSheet(
      wb,
      "Sales",
      [
        { header: "Menu Item*", key: "name", width: 32 },
        { header: "Code", key: "code", width: 10, note: "Optional. Matched first if given" },
        { header: "Category", key: "category", width: 16, note: "For reference only" },
        { header: "Qty Sold*", key: "qty", width: 11, note: "Number sold in the period. Blank or 0 = none sold" },
      ],
      items.map((m) => ({ name: m.name, code: m.code, category: m.category })),
    );
    addHelpSheet(wb, [
      "Sales upload (for menu engineering)",
      "Fill Qty Sold for each menu item for one period, e.g. one month, from your POS report. Then upload on Menu engineering.",
      "Items are matched by Code if given, otherwise by name. Rows for unknown items are reported so you can fix them.",
    ]);
    return workbookResponse(wb, `sales-template-${today}.xlsx`);
  }

  if (kind === "menu-prices") {
    const restaurantId = new URL(req.url).searchParams.get("restaurant");
    if (restaurantId && !(await canUseRestaurant("manager", restaurantId))) return new Response("Forbidden", { status: 403 });
    const restaurant = restaurantId ? await db.restaurant.findUnique({ where: { id: restaurantId } }) : null;
    if (!restaurant) return new Response("Choose a restaurant", { status: 400 });
    const { rows, settings } = await loadPricing(restaurant);
    const r2 = (n: number | null | undefined) => (n == null ? null : Math.round(n * 100) / 100);
    const ws = addSheet(
      wb,
      "Menu Prices",
      [
        { header: "Restaurant*", key: "restaurant", width: 18 },
        { header: "Menu Item*", key: "item", width: 30 },
        { header: "Code", key: "code", width: 10 },
        { header: "Category", key: "category", width: 14 },
        { header: `Cost Now (${restaurant.currency})`, key: "cost", width: 14, note: "For reference only" },
        { header: "Cost Complete", key: "complete", width: 10, note: "No = some ingredient prices are missing" },
        { header: "Current Price", key: "current", width: 13, note: "For reference only" },
        { header: "Food Cost Now %", key: "fc", width: 14, note: "For reference only" },
        { header: "Target %", key: "target", width: 9, note: "For reference only" },
        { header: "Suggested Price", key: "suggested", width: 14, note: "For reference only" },
        { header: "New Price*", key: "price", width: 12, note: settings.includesGst ? `Menu price INCLUDING ${settings.gstPercent}% GST. Blank = skip` : "Menu price excluding GST. Blank = skip" },
        { header: "Effective Date", key: "date", width: 13, note: "YYYY-MM-DD or DD/MM/YYYY. Blank = today" },
        { header: "Note", key: "note", width: 24 },
      ],
      rows.map((x) => ({
        restaurant: restaurant.code ?? restaurant.name, item: x.name, code: x.code, category: x.category,
        cost: r2(x.cost), complete: x.costComplete ? "Yes" : "No", current: x.current?.price ?? null,
        fc: r2(x.current?.foodCostPctNow), target: x.target, suggested: x.suggested, date: today,
      })),
    );
    ws.getColumn("cost").numFmt = "#,##0.00";
    addHelpSheet(wb, [
      "Menu prices upload",
      "Type the new menu price in New Price for each item you want to change, then upload this file on Bulk upload > Menu prices.",
      settings.includesGst ? `Prices INCLUDE ${settings.gstPercent}% GST, the way they are printed on the menu.` : "Prices EXCLUDE GST.",
      "Food cost % = cost ÷ price excluding GST. Every saved price keeps a snapshot of the recipe cost and ingredient prices at that moment.",
      "Columns marked 'for reference only' are ignored on upload.",
    ]);
    const slug = (restaurant.code ?? restaurant.name).toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return workbookResponse(wb, `menu-prices-${slug}-${today}.xlsx`);
  }

  return new Response("Unknown template", { status: 404 });
}
