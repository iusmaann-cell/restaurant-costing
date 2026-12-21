export function Change({ pct }: { pct: number | null | undefined }) {
  if (pct == null || Math.abs(pct) < 0.05) return <span className="text-stone-400">—</span>;
  const up = pct > 0;
  return <span className={up ? "text-red-700" : "text-emerald-700"}>{up ? "▲" : "▼"} {Math.abs(pct).toFixed(1)}%</span>;
}
