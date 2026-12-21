import { z } from "zod";
import { decimal, optionalText, requiredText } from "./forms";
import { recipeUnitsPerPack } from "./costing";
import { isUnit, parseUnit, UNITS } from "./units";

const unit = (label: string) =>
  z.preprocess((v) => parseUnit(v) ?? v, z.string({ error: `${label} is required` }).refine((u) => u in UNITS, `${label}: unknown unit`));

const blankTo = (fallback: unknown) => (v: unknown) => (v === undefined || v === "" || v === null ? fallback : v);

export const ingredientSchema = z
  .object({
    name: requiredText,
    code: optionalText,
    category: optionalText,
    purchaseUnit: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : "Pack"), z.string().max(50)),
    packCount: z.preprocess(blankTo(1), decimal({ min: 0.0001, label: "Items per pack" })),
    packSize: decimal({ min: 0.0001, label: "Pack size" }),
    packUnit: unit("Pack unit"),
    recipeUnit: unit("Recipe unit"),
    yieldPct: z.preprocess(blankTo(100), decimal({ min: 1, max: 100, label: "Yield %" })),
    density: z.preprocess(blankTo(1), decimal({ min: 0.01, max: 50, label: "Density (g per ml)" })),
    pieceQty: z.preprocess(blankTo(undefined), decimal({ min: 0.0001, label: "Piece size" }).optional()),
    pieceUnit: z.preprocess((v) => (v === "" || v == null ? undefined : (parseUnit(v) ?? v)), z.string().optional()),
    notes: optionalText,
  })
  // A piece unit without a piece size means "no piece size" (the form always sends a unit).
  .transform((d) => (d.pieceQty == null ? { ...d, pieceUnit: undefined } : d))
  .superRefine((d, ctx) => {
    if (d.pieceQty != null && !d.pieceUnit) ctx.addIssue({ code: "custom", message: "Piece size needs a unit", path: ["pieceUnit"] });
    if (d.pieceUnit) {
      if (!isUnit(d.pieceUnit)) ctx.addIssue({ code: "custom", message: `Piece unit: unknown unit`, path: ["pieceUnit"] });
      else if (UNITS[d.pieceUnit].dimension === "count") ctx.addIssue({ code: "custom", message: "Piece size must be a weight or volume, e.g. 150 g", path: ["pieceUnit"] });
    }
    if (ctx.issues?.length) return;
    if (recipeUnitsPerPack({ ...d, pieceQty: d.pieceQty ?? null, pieceUnit: d.pieceUnit ?? null }) == null) {
      ctx.addIssue({
        code: "custom",
        message: `Can't convert ${d.packUnit} to ${d.recipeUnit}. Set what one piece weighs (Piece size), or use more than 1 item per pack`,
        path: ["recipeUnit"],
      });
    }
  });

export type IngredientInput = z.infer<typeof ingredientSchema>;
