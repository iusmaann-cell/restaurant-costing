import ExcelJS from "exceljs";

export type RawRow = { rowNumber: number; values: Record<string, unknown> };

/** Header text -> canonical key: lowercase letters and digits only. */
export function headerKey(h: unknown): string {
  return String(h ?? "").toLowerCase().replace(/\*/g, "").replace(/[^a-z0-9]/g, "");
}

function cellValue(v: ExcelJS.CellValue): unknown {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("result" in v) return cellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join("");
    if ("text" in v) return (v as ExcelJS.CellHyperlinkValue).text;
    if ("error" in v) return null;
  }
  if (typeof v === "string") return v.trim();
  return v;
}

async function loadWorkbook(buf: ArrayBuffer, fileName: string): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  if (fileName.toLowerCase().endsWith(".csv")) {
    const { Readable } = await import("node:stream");
    await wb.csv.read(Readable.from(Buffer.from(buf)));
  } else {
    await wb.xlsx.load(buf);
  }
  return wb;
}

function sheetRows(ws: ExcelJS.Worksheet): RawRow[] {
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => (headers[col] = headerKey(cellValue(cell.value))));
  const rows: RawRow[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const values: Record<string, unknown> = {};
    let any = false;
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const key = headers[col];
      if (!key) return;
      const v = cellValue(cell.value);
      if (v !== null && v !== "") any = true;
      values[key] = v;
    });
    if (any) rows.push({ rowNumber, values });
  });
  return rows;
}

/**
 * Reads the first worksheet (or the one named `preferSheet`). Row 1 is the
 * header row. Blank rows are skipped. Also accepts CSV.
 */
export async function readSheet(buf: ArrayBuffer, fileName: string, preferSheet?: string): Promise<RawRow[]> {
  const wb = await loadWorkbook(buf, fileName);
  const ws = (preferSheet && wb.getWorksheet(preferSheet)) || wb.worksheets[0];
  return ws ? sheetRows(ws) : [];
}

/** Reads every worksheet, keyed by lower-cased sheet name. */
export async function readWorkbook(buf: ArrayBuffer, fileName: string): Promise<Map<string, RawRow[]>> {
  const wb = await loadWorkbook(buf, fileName);
  return new Map(wb.worksheets.map((ws) => [ws.name.trim().toLowerCase(), sheetRows(ws)]));
}

/** First non-empty value among header aliases. */
export function pick(values: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) {
    const v = values[headerKey(k)];
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}

export function str(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  return s === "" ? undefined : s;
}

export function toNumber(v: unknown): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v === "number") return v;
  const n = Number(String(v).replace(/,/g, "").replace(/^(rs\.?|pkr)\s*/i, "").replace(/%$/, "").trim());
  return Number.isFinite(n) ? n : NaN;
}

/** Accepts Excel dates, YYYY-MM-DD, and DD/MM/YYYY (or DD-MM-YYYY). Returns YYYY-MM-DD. */
export function toIsoDate(v: unknown): string | undefined | null {
  if (v === undefined || v === null || v === "") return undefined;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === "number") {
    // Excel serial date
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return fmt(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return fmt(+m[3], +m[2], +m[1]);
  return null;
}

function fmt(y: number, mo: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

export type Column = { header: string; key: string; width?: number; note?: string };

export function addSheet(wb: ExcelJS.Workbook, name: string, columns: Column[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 16 }));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF047857" } };
  columns.forEach((c, i) => {
    if (c.note) header.getCell(i + 1).note = c.note;
  });
  rows.forEach((r) => ws.addRow(r));
  return ws;
}

export function addHelpSheet(wb: ExcelJS.Workbook, lines: string[]) {
  const ws = wb.addWorksheet("How to fill");
  ws.getColumn(1).width = 110;
  lines.forEach((l, i) => {
    const row = ws.addRow([l]);
    if (i === 0) row.font = { bold: true, size: 13 };
  });
}

export async function workbookResponse(wb: ExcelJS.Workbook, fileName: string): Promise<Response> {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
