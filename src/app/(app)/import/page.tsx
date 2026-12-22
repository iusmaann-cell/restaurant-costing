import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { ImportWizard } from "@/components/ImportWizard";
import { activeRestaurants } from "@/lib/queries";
import { date } from "@/lib/format";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  const [restaurants, logs] = await Promise.all([
    activeRestaurants(),
    db.importLog.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <PageHeader title="Bulk upload" subtitle="Download a template, fill it in Excel, then upload it. You see every row checked before anything is saved." />
      <ImportWizard restaurants={restaurants.map((r) => ({ id: r.id, name: r.name }))} initialKind={kind === "prices" || kind === "recipes" || kind === "menu-prices" ? kind : "ingredients"} />
      {logs.length > 0 && (
        <section className="card mt-6 overflow-x-auto">
          <h2 className="mb-3 h2">Recent uploads</h2>
          <table className="table table-stack">
            <thead><tr><th>Date</th><th>Type</th><th>File</th><th className="num">Added</th><th className="num">Updated</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}><td data-label="Date">{date(l.createdAt)}</td><td data-label="Type" className="capitalize">{l.kind}</td><td>{l.fileName}</td><td data-label="Added" className="num">{l.created}</td><td data-label="Updated" className="num">{l.updated}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
