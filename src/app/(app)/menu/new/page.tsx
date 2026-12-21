import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { RecipeEditor } from "@/components/RecipeEditor";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { editorData } from "@/lib/recipe-pages";
import { menuCategories } from "@/lib/queries";

export default async function NewMenuItemPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const sp = await searchParams;
  const d = await editorData(sp.restaurant);
  return (
    <>
      <PageHeader title="Add menu item" actions={d.restaurants.length > 1 && <Suspense><RestaurantPicker restaurants={d.restaurants} selectedId={d.selected?.id} /></Suspense>} />
      <RecipeEditor
        kind="menu"
        initial={{ name: "", code: "", category: "", notes: "", active: true, lines: [] }}
        options={d.options}
        categories={await menuCategories()}
        restaurants={d.restaurants}
        costContext={d.costContext}
      />
    </>
  );
}
