import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { activeRestaurants } from "@/lib/queries";
import { ALERT_KINDS, DRIFT_PCT, restaurantAlerts, SPIKE_PCT, type Alert } from "@/lib/alerts";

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
        subtitle={`Food cost above target, losses on a channel, costs that moved ${DRIFT_PCT}% or more since you set the price, ingredient prices that jumped ${SPIKE_PCT}% or more in 60 days, and missing data.`}
      />
      <div className="chips mb-4">
        <Link href={`/alerts${qs()}`} className={`chip ${!sp.kind ? "chip-on" : ""}`}>All</Link>
        {kinds.filter((k) => counts.get(k)).map((k) => (
          <Link key={k} href={`/alerts${qs(k)}`} className={`chip ${sp.kind === k ? "chip-on" : ""}`}>
            {ALERT_KINDS[k]} {counts.get(k)}
          </Link>
        ))}
        {restaurants.length > 1 && (
          <span className="flex gap-2 md:ml-auto">
            {restaurants.map((r) => (
              <Link key={r.id} href={`/alerts?restaurant=${r.id}${sp.kind ? `&kind=${sp.kind}` : ""}`} className={`chip ${sp.restaurant === r.id ? "chip-on" : ""}`}>{r.name}</Link>
            ))}
          </span>
        )}
      </div>
      {all.map(({ r, alerts }) => {
        const shown = alerts.filter((a) => !sp.kind || a.kind === sp.kind);
        return (
          <section key={r.id} className="mb-7">
            <h2 className="h2 mb-3">{r.name} <span className="text-sm font-normal text-stone-500">{shown.length} alert{shown.length === 1 ? "" : "s"}</span></h2>
            {shown.length === 0 ? (
              <p className="text-sm text-stone-500">Nothing to look at.</p>
            ) : (
              <ul className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                {shown.map((a, i) => (
                  <li key={i} className="flex flex-col gap-x-5 gap-y-1 border-t border-stone-200 px-4 py-3.5 first:border-t-0 md:flex-row md:items-baseline">
                    <Link href={a.href} className="font-semibold hover:underline md:w-56 md:shrink-0">{a.title}</Link>
                    <span className="flex-1 text-[15px]">{a.detail}</span>
                    <span className={`text-sm md:text-right ${a.level === "high" ? "font-semibold text-red-700" : "text-stone-500"}`}>{ALERT_KINDS[a.kind]}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {restaurants.length === 0 && <p className="card text-stone-500">Add a restaurant first.</p>}
    </>
  );
}
