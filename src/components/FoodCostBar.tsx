/** True when a food cost is above target (with the rounding slack used everywhere). */
export const isOver = (value: number | null | undefined, target: number) => value != null && value > target + 0.05;

/**
 * Food cost against its target. The tick is the target and always sits at 60%
 * of the width, so bars with different targets can be compared at a glance.
 */
export function FoodCostBar({ value, target, height = 8 }: { value: number | null | undefined; target: number; height?: number }) {
  const width = value == null || !(target > 0) ? 0 : Math.max(0, Math.min(100, (value / target) * 60));
  return (
    <div aria-hidden="true" className="relative w-full rounded-full bg-track" style={{ height }}>
      <div className={`h-full rounded-full ${isOver(value, target) ? "bg-red-700" : "bg-bar"}`} style={{ width: `${width}%` }} />
      <div className="absolute -inset-y-1 left-[60%] w-0.5 bg-ink" />
    </div>
  );
}

/** Food cost % with its bar underneath. */
export function FoodCost({ value, target }: { value: number | null | undefined; target: number }) {
  if (value == null) return <span className="text-stone-400">—</span>;
  return (
    <div className="flex min-w-24 flex-col gap-2 text-left">
      <strong className={`tabular-nums ${isOver(value, target) ? "text-red-700" : ""}`}>{value.toFixed(1)}%</strong>
      <FoodCostBar value={value} target={target} />
    </div>
  );
}
