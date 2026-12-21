import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { IngredientForm } from "@/components/IngredientForm";
import { ingredientCategories } from "@/lib/queries";

export default async function EditIngredientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const i = await db.ingredient.findUnique({ where: { id } });
  if (!i) notFound();
  return (
    <>
      <PageHeader title={`Edit ${i.name}`} />
      <IngredientForm
        ingredient={{ ...i, packSize: Number(i.packSize), yieldPct: Number(i.yieldPct) }}
        categories={await ingredientCategories()}
      />
    </>
  );
}
