import { db } from "./db";
import { pick, str, toIsoDate, toNumber, type RawRow } from "./excel";
import { ingredientSchema, type IngredientInput } from "./ingredient-schema";
import { pctChange } from "./costing";
import { currentPrices, toDateOnly } from "./prices";

export type ImportKind = "ingredients" | "prices" | "recipes" | "menu-prices";
export type RowStatus = "new" | "update" | "unchanged" | "skip" | "error";

export type PreviewRow = {
  rowNumber: number;
  status: RowStatus;
  messages: string[];
  cells: string[]; // what to show in the preview table
};

export type Preview = {
  kind: ImportKind;
  columns: string[];
  rows: PreviewRow[];
  counts: Record<RowStatus, number>;
};

function counts(rows: PreviewRow[]): Record<RowStatus, number> {
  const c = { new: 0, update: 0, unchanged: 0, skip: 0, error: 0 };
  rows.forEach((r) => c[r.status]++);
  return c;
}

const lc = (s: string) => s.trim().toLowerCase();

// ---------------------------------------------------------------- ingredients

type IngredientPlan = { preview: Preview; ops: { id?: string; data: Omit<IngredientInput, "code"> & { code: string | null } }[] };

export async function planIngredients(raw: RawRow[]): Promise<IngredientPlan> {
  const existing = await db.ingredient.findMany();
  const byName = new Map(existing.map((i) => [lc(i.name), i]));
  const byCode = new Map(existing.filter((i) => i.code).map((i) => [lc(i.code!), i]));
  const seenNames = new Map<string, number>();
  const seenCodes = new Map<string, number>();
  const rows: PreviewRow[] = [];
  const ops: IngredientPlan["ops"] = [];

  for (const r of raw) {
    const v = r.values;
    const input = {
      name: str(pick(v, "name", "ingredient", "ingredient name", "item")),
      code: str(pick(v, "code", "sku", "item code")),
      category: str(pick(v, "category", "group")),
      purchaseUnit: str(pick(v, "purchase unit", "purchase unit name", "buy unit")),
      packCount: str(pick(v, "items per pack", "pieces per pack", "pack count", "qty in pack")),
      packSize: str(pick(v, "pack size", "item size", "size per item", "pack qty", "quantity per pack", "qty per purchase unit")),
      packUnit: str(pick(v, "pack unit", "unit")),
      recipeUnit: str(pick(v, "recipe unit", "usage unit", "use unit")),
      yieldPct: str(pick(v, "yield %", "yield", "yield percent", "yield pct")),
      density: str(pick(v, "density", "density g per ml", "density (g/ml)", "g per ml")),
      pieceQty: str(pick(v, "piece size", "piece weight", "weight per piece")),
      pieceUnit: str(pick(v, "piece unit", "piece weight unit")),
      notes: str(pick(v, "notes", "note", "remarks")),
    };
    const cells = [input.name ?? "", input.code ?? "", input.category ?? "", `${input.purchaseUnit ?? "Pack"} of ${input.packCount && input.packCount !== "1" ? `${input.packCount} × ` : ""}${input.packSize ?? "?"} ${input.packUnit ?? "?"}`, input.recipeUnit ?? "", input.yieldPct ?? "100"];
    const parsed = ingredientSchema.safeParse(input);
    if (!parsed.success) {
      rows.push({ rowNumber: r.rowNumber, status: "error", messages: parsed.error.issues.map((i) => i.message), cells });
      continue;
    }
    const d = parsed.data;
    const code = d.code ? d.code.toUpperCase() : null;
    const messages: string[] = [];
    const dupName = seenNames.get(lc(d.name));
    if (dupName) messages.push(`Same name as row ${dupName}`);
    const dupCode = code ? seenCodes.get(lc(code)) : undefined;
    if (dupCode) messages.push(`Same code as row ${dupCode}`);
    seenNames.set(lc(d.name), r.rowNumber);
    if (code) seenCodes.set(lc(code), r.rowNumber);

    // Match by code first (lets you rename via upload), then by name.
    const match = (code && byCode.get(lc(code))) || byName.get(lc(d.name));
    if (match) {
      const other = byName.get(lc(d.name));
      if (other && other.id !== match.id) messages.push(`Name "${d.name}" already belongs to another ingredient`);
      const otherCode = code ? byCode.get(lc(code)) : undefined;
      if (otherCode && otherCode.id !== match.id) messages.push(`Code ${code} already belongs to another ingredient`);
    }
    if (messages.length) {
      rows.push({ rowNumber: r.rowNumber, status: "error", messages, cells });
      continue;
    }
    if (match) {
      const same =
        match.name === d.name && (match.code ?? null) === code && (match.category ?? undefined) === d.category &&
        match.purchaseUnit === d.purchaseUnit && Number(match.packCount) === d.packCount && Number(match.packSize) === d.packSize && match.packUnit === d.packUnit &&
        Number(match.density) === d.density && (match.pieceQty == null ? null : Number(match.pieceQty)) === (d.pieceQty ?? null) && (match.pieceUnit ?? null) === (d.pieceUnit ?? null) &&
        match.recipeUnit === d.recipeUnit && Number(match.yieldPct) === d.yieldPct && (match.notes ?? undefined) === d.notes;
      if (same) {
        rows.push({ rowNumber: r.rowNumber, status: "unchanged", messages: [], cells });
        continue;
      }
      const changes: string[] = [];
      if (Number(match.packSize) !== d.packSize || match.packUnit !== d.packUnit || Number(match.packCount) !== d.packCount)
        changes.push(`pack ${Number(match.packCount)} × ${Number(match.packSize)} ${match.packUnit} → ${d.packCount} × ${d.packSize} ${d.packUnit}`);
      if (match.recipeUnit !== d.recipeUnit) changes.push(`recipe unit ${match.recipeUnit} → ${d.recipeUnit}`);
      if (Number(match.yieldPct) !== d.yieldPct) changes.push(`yield ${Number(match.yieldPct)}% → ${d.yieldPct}%`);
      if (match.name !== d.name) changes.push(`renamed from "${match.name}"`);
      rows.push({ rowNumber: r.rowNumber, status: "update", messages: changes, cells });
      ops.push({ id: match.id, data: { ...d, code } });
    } else {
      rows.push({ rowNumber: r.rowNumber, status: "new", messages: [], cells });
      ops.push({ data: { ...d, code } });
    }
  }
  return {
    preview: { kind: "ingredients", columns: ["Name", "Code", "Category", "Purchase", "Recipe unit", "Yield %"], rows, counts: counts(rows) },
    ops,
  };
}

export async function applyIngredients(ops: IngredientPlan["ops"]) {
  let created = 0, updated = 0;
  await db.$transaction(async (tx) => {
    for (const op of ops) {
      const data = { ...op.data, category: op.data.category ?? null, notes: op.data.notes ?? null, pieceQty: op.data.pieceQty ?? null, pieceUnit: op.data.pieceUnit ?? null };
      if (op.id) {
        await tx.ingredient.update({ where: { id: op.id }, data });
        updated++;
      } else {
        await tx.ingredient.create({ data });
        created++;
      }
    }
  }, { timeout: 60_000 });
  return { created, updated };
}

// --------------------------------------------------------------------- prices

type PriceOp = { restaurantId: string; ingredientId: string; price: number; effectiveDate: string; supplierName?: string; notes?: string };
type PricePlan = { preview: Preview; ops: PriceOp[]; newSuppliers: string[] };

export async function planPrices(raw: RawRow[], defaultRestaurantId?: string): Promise<PricePlan> {
  const [restaurants, ingredients, suppliers] = await Promise.all([
    db.restaurant.findMany(),
    db.ingredient.findMany(),
    db.supplier.findMany(),
  ]);
  const restByKey = new Map<string, (typeof restaurants)[number]>();
  for (const r of restaurants) {
    restByKey.set(lc(r.name), r);
    if (r.code) restByKey.set(lc(r.code), r);
  }
  const ingByKey = new Map<string, (typeof ingredients)[number]>();
  for (const i of ingredients) {
    ingByKey.set(lc(i.name), i);
    if (i.code) ingByKey.set(lc(i.code), i);
  }
  const supplierNames = new Set(suppliers.map((s) => lc(s.name)));
  const newSuppliers = new Map<string, string>();
  const priceCache = new Map<string, Awaited<ReturnType<typeof currentPrices>>>();
  const seen = new Map<string, number>();
  const today = new Date().toISOString().slice(0, 10);

  const rows: PreviewRow[] = [];
  const ops: PriceOp[] = [];
  for (const r of raw) {
    const v = r.values;
    const restKey = str(pick(v, "restaurant", "restaurant code", "branch", "outlet"));
    const ingKey = str(pick(v, "ingredient code", "code")) ?? str(pick(v, "ingredient", "ingredient name", "name", "item"));
    const ingName = str(pick(v, "ingredient", "ingredient name", "name", "item"));
    const priceRaw = pick(v, "new price", "price", "rate", "cost");
    const dateRaw = pick(v, "effective date", "date", "price date");
    const supplierName = str(pick(v, "supplier", "vendor"));
    const notes = str(pick(v, "notes", "note", "remarks"));

    const restaurant = restKey ? restByKey.get(lc(restKey)) : restaurants.find((x) => x.id === defaultRestaurantId);
    const ingredient = (ingKey && ingByKey.get(lc(ingKey))) || (ingName && ingByKey.get(lc(ingName))) || undefined;
    const price = toNumber(priceRaw);
    const isoDate = toIsoDate(dateRaw);
    const cells = [restaurant?.name ?? restKey ?? "", ingredient?.name ?? ingName ?? ingKey ?? "", priceRaw == null ? "" : String(priceRaw), isoDate ?? String(dateRaw ?? today), supplierName ?? ""];

    if (price === undefined) {
      rows.push({ rowNumber: r.rowNumber, status: "skip", messages: ["No price entered"], cells });
      continue;
    }
    const errors: string[] = [];
    if (!restaurant) errors.push(restKey ? `Unknown restaurant "${restKey}"` : "Restaurant is missing (fill the column or pick one above)");
    if (!ingredient) errors.push(ingKey || ingName ? `Unknown ingredient "${ingName ?? ingKey}". Upload it in the ingredients file first.` : "Ingredient is missing");
    if (Number.isNaN(price) || price < 0) errors.push(`Price "${String(priceRaw)}" is not a valid number`);
    if (isoDate === null) errors.push(`Date "${String(dateRaw)}" is not valid. Use YYYY-MM-DD or DD/MM/YYYY`);
    if (restaurant && ingredient && !errors.length) {
      const key = `${restaurant.id}|${ingredient.id}`;
      const dup = seen.get(key);
      if (dup) errors.push(`Same restaurant and ingredient as row ${dup}`);
      seen.set(key, r.rowNumber);
    }
    if (errors.length) {
      rows.push({ rowNumber: r.rowNumber, status: "error", messages: errors, cells });
      continue;
    }
    const messages: string[] = [];
    let cur = priceCache.get(restaurant!.id);
    if (!cur) {
      cur = await currentPrices(restaurant!.id);
      priceCache.set(restaurant!.id, cur);
    }
    const existing = cur.get(ingredient!.id);
    if (existing && Math.abs(existing.price - price!) < 0.005) {
      rows.push({ rowNumber: r.rowNumber, status: "unchanged", messages: ["Same as current price, not saved again"], cells });
      continue;
    }
    if (existing) {
      const ch = pctChange(price!, existing.price);
      messages.push(`Was ${existing.price.toLocaleString("en-US")}${ch != null ? ` (${ch > 0 ? "+" : ""}${ch.toFixed(1)}%)` : ""}`);
      if (ch != null && Math.abs(ch) >= 50) messages.push("Big change, please double-check");
    }
    if (supplierName && !supplierNames.has(lc(supplierName))) {
      newSuppliers.set(lc(supplierName), supplierName);
      messages.push(`New supplier "${supplierName}" will be added`);
    }
    rows.push({ rowNumber: r.rowNumber, status: existing ? "update" : "new", messages, cells });
    ops.push({ restaurantId: restaurant!.id, ingredientId: ingredient!.id, price: price!, effectiveDate: isoDate ?? today, supplierName, notes });
  }
  return {
    preview: { kind: "prices", columns: ["Restaurant", "Ingredient", "Price", "Date", "Supplier"], rows, counts: counts(rows) },
    ops,
    newSuppliers: [...newSuppliers.values()],
  };
}

export async function applyPrices(plan: PricePlan) {
  return db.$transaction(async (tx) => {
    for (const name of plan.newSuppliers) await tx.supplier.create({ data: { name } });
    const suppliers = await tx.supplier.findMany();
    const sid = new Map(suppliers.map((s) => [lc(s.name), s.id]));
    await tx.ingredientPrice.createMany({
      data: plan.ops.map((o) => ({
        restaurantId: o.restaurantId,
        ingredientId: o.ingredientId,
        price: o.price,
        effectiveDate: toDateOnly(o.effectiveDate),
        supplierId: o.supplierName ? sid.get(lc(o.supplierName)) ?? null : null,
        notes: o.notes ?? null,
        source: "import",
      })),
    });
    return { created: plan.ops.length, updated: 0 };
  }, { timeout: 60_000 });
}
