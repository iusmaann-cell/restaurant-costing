import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { RecipeEditor } from "@/components/RecipeEditor";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { editorData } from "@/lib/recipe-pages";
import { prepCategories } from "@/lib/queries";

export default async function NewPrepPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const sp = await searchParams;
  const d = await editorData(sp.restaurant);
  return (
    <>
      <PageHeader title="Add prep item" actions={d.restaurants.length > 1 && <Suspense><RestaurantPicker restaurants={d.restaurants} selectedId={d.selected?.id} /></Suspense>} />
      <RecipeEditor
        kind="prep"
        initial={{ name: "", code: "", category: "", notes: "", active: true, yieldQty: "1", yieldUnit: "kg", lines: [] }}
        options={d.options}
        categories={await prepCategories()}
        restaurants={d.restaurants}
        costContext={d.costContext}
      />
    </>
  );
}
