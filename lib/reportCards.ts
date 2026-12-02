// Report rows as cards, for screens too narrow for a wide table. Pure helpers: which
// columns to show, which one names the row, how a value reads, and a plain text search.
import { pickLabelColumn } from "./reportTotals";

export type ReportRow = Record<string, unknown>;

/** How many fields a card shows before "more". */
export const CARD_FIELD_LIMIT = 6;
/** How many cards are added per "Show more". */
export const CARD_PAGE_SIZE = 30;

/** The report's columns in order, without the ones the report hides (names compared in upper case). */
export function cardColumns(rows: readonly ReportRow[], hiddenColumns: readonly string[] = []): string[] {
  if (rows.length === 0) return [];
  const hidden = new Set(hiddenColumns.map((column) => column.toUpperCase()));
  return Object.keys(rows[0]).filter((column) => !hidden.has(column.toUpperCase()));
}

/** The column that names a row (first text column, e.g. a student or school name), if any. */
export function cardTitleColumn(columns: readonly string[], rows: readonly ReportRow[]): string | undefined {
  return pickLabelColumn(columns, [], rows as ReportRow[]);
}

/** A cell as text. Numbers get separators ("%" columns a percent sign); dates lose a midnight time. */
export function formatCardValue(value: unknown, column = ""): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " ");
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    if (column.includes("%")) return `${value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  return String(value).trim();
}

/**
 * Rows where every word typed appears somewhere in the visible columns (any case).
 * IDs are matched as stored, without separators, so "12345" finds student 12345.
 */
export function searchRows<T extends ReportRow>(rows: readonly T[], columns: readonly string[], text: string): T[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const haystack = columns
      .map((column) => {
        const value = row[column];
        return typeof value === "number" ? `${value} ${formatCardValue(value, column)}` : formatCardValue(value, column);
      })
      .join(" ")
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Student link target for a row: its `id` and `sc` columns (any case), when both are present. */
export function rowStudentKey(row: ReportRow): { column: string; id: string; sc: string } | null {
  const idColumn = Object.keys(row).find((key) => key.toLowerCase() === "id");
  const scColumn = Object.keys(row).find((key) => key.toLowerCase() === "sc");
  if (!idColumn || !scColumn) return null;
  const id = row[idColumn];
  const sc = row[scColumn];
  if (id === null || id === undefined || id === "" || sc === null || sc === undefined || sc === "") return null;
  return { column: idColumn, id: String(id), sc: String(sc) };
}
