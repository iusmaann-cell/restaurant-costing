import { PageHeader } from "@/components/PageHeader";
import { RecipeEditor } from "@/components/RecipeEditor";
import { editorData } from "@/lib/recipe-pages";
import { menuCategories } from "@/lib/queries";

export default async function NewMenuItemPage({ searchParams }: { searchParams: Promise<{ restaurant?: string; kind?: string }> }) {
  const sp = await searchParams;
  const d = await editorData(sp.restaurant);
  return (
    <>
      <PageHeader title={sp.kind === "combo" ? "Add deal" : "Add dish"} />
      <RecipeEditor
        kind="menu"
        initial={{ name: "", code: "", category: sp.kind === "combo" ? "Deals" : "", notes: "", active: true, lines: [], menuKind: sp.kind === "combo" ? "combo" : "item" }}
        options={d.options}
        categories={await menuCategories()}
        restaurants={d.restaurants}
        modifierGroups={d.modifierGroups}
        costContext={d.costContext}
      />
    </>
  );
}
