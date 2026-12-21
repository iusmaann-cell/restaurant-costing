import { z } from "zod";
import { decimal, optionalText, requiredText } from "./forms";
import { parseUnit, sameDimension, UNITS } from "./units";

const unit = (label: string) =>
  z.preprocess((v) => parseUnit(v) ?? v, z.string().refine((u) => u in UNITS, `${label}: unknown unit`));

export const ingredientSchema = z
  .object({
    name: requiredText,
    code: optionalText,
    category: optionalText,
    purchaseUnit: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : "Pack"), z.string().max(50)),
    packSize: decimal({ min: 0.0001, label: "Pack size" }),
    packUnit: unit("Pack unit"),
    recipeUnit: unit("Recipe unit"),
    yieldPct: z.preprocess((v) => (v === undefined || v === "" || v === null ? 100 : v), decimal({ min: 1, max: 100, label: "Yield %" })),
    notes: optionalText,
  })
  .refine((d) => sameDimension(d.packUnit, d.recipeUnit), {
    message: "Pack unit and recipe unit must both be weight, both volume, or both count",
    path: ["recipeUnit"],
  });

export type IngredientInput = z.infer<typeof ingredientSchema>;
