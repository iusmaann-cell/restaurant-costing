export function Change({ pct }: { pct: number | null | undefined }) {
  if (pct == null) return <span className="text-stone-500">—</span>;
  if (Math.abs(pct) < 0.05) return <span className="text-stone-500">Same</span>;
  return <span className={pct > 0 ? "text-red-700" : "text-emerald-700"}>{pct > 0 ? "Up" : "Down"} {Math.abs(pct).toFixed(1)}%</span>;
}
