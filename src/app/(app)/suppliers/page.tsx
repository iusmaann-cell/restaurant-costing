import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SupplierForm } from "@/components/SupplierForm";
import { SupplierRow } from "@/components/SupplierRow";

export default async function SuppliersPage() {
  const suppliers = await db.supplier.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { prices: true } } },
  });
  return (
    <>
      <PageHeader title="Suppliers" subtitle="Optional. Pick a supplier when entering a price to see where each price came from." />
      <div className="card mb-6"><SupplierForm /></div>
      <div className="card overflow-x-auto p-0">
        <table className="table table-stack">
          <thead><tr><th>Name</th><th>Phone</th><th>Notes</th><th className="num">Price entries</th><th></th></tr></thead>
          <tbody>
            {suppliers.map((s) => (
              <SupplierRow key={s.id} s={{ id: s.id, name: s.name, phone: s.phone, notes: s.notes, active: s.active, priceCount: s._count.prices }} />
            ))}
            {suppliers.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-stone-500">No suppliers yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
