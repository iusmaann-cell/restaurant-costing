import { money } from "@/lib/format";

/** Cost with an "incomplete" marker when prices are missing or lines are broken. */
export function CostCell({ total, missing, errors, currency }: { total: number; missing: string[]; errors: string[]; currency: string }) {
  const title = [missing.length ? `No price: ${missing.join(", ")}` : "", errors.join("; ")].filter(Boolean).join(" · ");
  return (
    <span title={title || undefined} className="whitespace-nowrap">
      {money(total, currency)}
      {(missing.length > 0 || errors.length > 0) && <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800">incomplete</span>}
    </span>
  );
}
