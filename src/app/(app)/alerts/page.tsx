import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { activeRestaurants } from "@/lib/queries";
import { ALERT_KINDS, DRIFT_PCT, restaurantAlerts, SPIKE_PCT, type Alert } from "@/lib/alerts";

const LEVEL = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-stone-100 text-stone-700",
};

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ restaurant?: string; kind?: string }> }) {
  const sp = await searchParams;
  const restaurants = await activeRestaurants();
  const list = sp.restaurant ? restaurants.filter((r) => r.id === sp.restaurant) : restaurants;
  const all = await Promise.all(list.map(async (r) => ({ r, alerts: await restaurantAlerts(r) })));
  const kinds = Object.keys(ALERT_KINDS) as Alert["kind"][];
  const counts = new Map<string, number>();
  all.forEach(({ alerts }) => alerts.forEach((a) => counts.set(a.kind, (counts.get(a.kind) ?? 0) + 1)));
  const qs = (k?: string) => {
    const p = new URLSearchParams();
    if (sp.restaurant) p.set("restaurant", sp.restaurant);
    if (k) p.set("kind", k);
    const s = p.toString();
    return s ? `?${s}` : "";
  };
  return (
    <>
      <PageHeader
        title="Alerts"
        subtitle={`Things to look at: food cost above target, losses on a channel, costs that moved ${DRIFT_PCT}%+ since you set the price, ingredient prices that jumped ${SPIKE_PCT}%+ in the last 60 days, and missing data.`}
      />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href={`/alerts${qs()}`} className={`rounded-full border px-3 py-1 ${!sp.kind ? "border-emerald-600 bg-emerald-50" : "border-stone-300"}`}>All</Link>
        {kinds.filter((k) => counts.get(k)).map((k) => (
          <Link key={k} href={`/alerts${qs(k)}`} className={`rounded-full border px-3 py-1 ${sp.kind === k ? "border-emerald-600 bg-emerald-50" : "border-stone-300"}`}>
            {ALERT_KINDS[k]} ({counts.get(k)})
          </Link>
        ))}
        {restaurants.length > 1 && (
          <span className="ml-auto flex gap-2">
            {restaurants.map((r) => (
              <Link key={r.id} href={`/alerts?restaurant=${r.id}${sp.kind ? `&kind=${sp.kind}` : ""}`} className={`rounded-full border px-3 py-1 ${sp.restaurant === r.id ? "border-emerald-600 bg-emerald-50" : "border-stone-300"}`}>{r.name}</Link>
            ))}
          </span>
        )}
      </div>
      {all.map(({ r, alerts }) => {
        const shown = alerts.filter((a) => !sp.kind || a.kind === sp.kind);
        return (
          <section key={r.id} className="card mb-4 overflow-x-auto">
            <h2 className="mb-2 font-semibold">{r.name} <span className="text-sm font-normal text-stone-500">{shown.length} alert{shown.length === 1 ? "" : "s"}</span></h2>
            {shown.length === 0 ? (
              <p className="text-sm text-stone-500">Nothing to look at.</p>
            ) : (
              <table className="table">
                <tbody>
                  {shown.map((a, i) => (
                    <tr key={i}>
                      <td className="w-20"><span className={`rounded px-2 py-0.5 text-xs ${LEVEL[a.level]}`}>{a.level}</span></td>
                      <td className="w-56 text-stone-500">{ALERT_KINDS[a.kind]}</td>
                      <td><Link href={a.href} className="link font-medium">{a.title}</Link></td>
                      <td className="text-stone-700">{a.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
      {restaurants.length === 0 && <p className="card text-stone-500">Add a restaurant first.</p>}
    </>
  );
}
