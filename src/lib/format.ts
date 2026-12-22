/** PKR is shown the way menus print it. */
const symbol = (currency: string) => (currency === "PKR" ? "Rs" : currency);

export function money(n: number | null | undefined, currency = "PKR", digits = 2): string {
  if (n == null || Number.isNaN(n)) return "—";
  return `${symbol(currency)} ${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** Small per-unit costs (e.g. per gram) need more decimals to be useful. */
export function unitMoney(n: number | null | undefined, currency = "PKR"): string {
  if (n == null || Number.isNaN(n)) return "—";
  const digits = Math.abs(n) >= 10 ? 2 : Math.abs(n) >= 0.1 ? 3 : 4;
  return money(n, currency, digits);
}

export function num(n: number | null | undefined, digits = 2): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function date(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today as yyyy-mm-dd where the restaurants are. Servers run on UTC, which is still yesterday until 5 am in Pakistan. */
export function todayIso(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
}

/** "Carton of 10 × 1.5 kg" or "Bag of 25 kg". */
export function packLabel(i: { purchaseUnit: string; packCount?: unknown; packSize: unknown; packUnit: string }): string {
  const count = i.packCount == null ? 1 : Number(i.packCount);
  const size = num(Number(i.packSize), 4);
  if (count === 1 && i.purchaseUnit.trim().toLowerCase() === i.packUnit) return `${size} ${i.packUnit}`; // bought loose
  return count !== 1 ? `${i.purchaseUnit} of ${num(count, 4)} × ${size} ${i.packUnit}` : `${i.purchaseUnit} of ${size} ${i.packUnit}`;
}
