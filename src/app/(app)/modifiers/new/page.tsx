import { PageHeader } from "@/components/PageHeader";
import { ModifierGroupEditor } from "@/components/ModifierGroupEditor";
import { editorData } from "@/lib/recipe-pages";

export default async function NewModifierGroup({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const d = await editorData((await searchParams).restaurant);
  return (
    <>
      <PageHeader title="New choice group" />
      <ModifierGroupEditor
        initial={{ name: "", minSelect: 0, maxSelect: 1, options: [] }}
        options={d.options}
        currency={d.costContext.currency}
        restaurantName={d.costContext.restaurantName}
        usedBy={[]}
      />
    </>
  );
}
