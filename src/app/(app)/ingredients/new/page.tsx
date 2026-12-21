import { PageHeader } from "@/components/PageHeader";
import { IngredientForm } from "@/components/IngredientForm";
import { ingredientCategories } from "@/lib/queries";

export default async function NewIngredientPage() {
  return (
    <>
      <PageHeader title="Add ingredient" />
      <IngredientForm categories={await ingredientCategories()} />
    </>
  );
}
