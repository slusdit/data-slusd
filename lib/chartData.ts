/**
 * Chart data helpers shared by the dashboard favourites and the report chart tab.
 *
 * Reports scoped to the whole district return one row per school per category
 * value (for example one row per school per date). A category axis plots every
 * row, so repeated categories draw a zig-zag back and forth over the same
 * x position and area/line charts turn into overlapping noise. Charts want one
 * point per category, so duplicate categories are summed here.
 */

export type ChartRow = Record<string, unknown>;

/** Parse a cell into a number; returns undefined for blanks and non-numeric text. */
export function toChartNumber(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed.replace(/[,%$]/g, ""));
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

/**
 * Collapse rows that share the same `xKey` value into one row per category,
 * summing every `yKey`. Category order is the order of first appearance.
 * Rows without an x value are dropped. Non-numeric y cells count as 0 when a
 * category has any numeric value, and stay untouched when none do. Other
 * columns keep the first row's value.
 *
 * Rows are returned unchanged when there are no duplicate categories, so
 * single-school reports keep their original rows (and any extra columns
 * used by tooltips).
 */
export function aggregateByCategory(rows: ChartRow[], xKey: string, yKeys: string[]): ChartRow[] {
  if (!xKey || !yKeys.length || rows.length < 2) return rows;

  const groups = new Map<string, { row: ChartRow; sums: Map<string, number | undefined> }>();
  let duplicates = false;

  for (const row of rows) {
    const rawX = row[xKey];
    if (rawX === null || rawX === undefined || rawX === "") continue;
    const x = String(rawX);
    const existing = groups.get(x);
    if (!existing) {
      const sums = new Map<string, number | undefined>();
      for (const key of yKeys) sums.set(key, toChartNumber(row[key]));
      groups.set(x, { row, sums });
      continue;
    }
    duplicates = true;
    for (const key of yKeys) {
      const n = toChartNumber(row[key]);
      if (n === undefined) continue;
      existing.sums.set(key, (existing.sums.get(key) ?? 0) + n);
    }
  }

  if (!duplicates) return rows;

  return Array.from(groups.values()).map(({ row, sums }) => {
    const out: ChartRow = { ...row };
    for (const key of yKeys) {
      const sum = sums.get(key);
      if (sum !== undefined) out[key] = sum;
    }
    return out;
  });
}

// ---------- heatmap ----------

/** Keys of the long-format rows produced by heatmapCells. */
export const HEATMAP_Y_KEY = "__measure";
export const HEATMAP_VALUE_KEY = "__value";

/**
 * Heatmap input: one cell per category per measure. The report's rows are
 * wide (one column per y key), so they are summed per category like every
 * other chart and then unpivoted. Cells without a numeric value are left out.
 */
export function heatmapCells(rows: ChartRow[], xKey: string, yKeys: string[]): ChartRow[] {
  if (!xKey || !yKeys.length) return [];
  const cells: ChartRow[] = [];
  for (const row of aggregateByCategory(rows, xKey, yKeys)) {
    const rawX = row[xKey];
    if (rawX === null || rawX === undefined || rawX === "") continue;
    for (const key of yKeys) {
      const value = toChartNumber(row[key]);
      if (value === undefined) continue;
      cells.push({ [xKey]: String(rawX), [HEATMAP_Y_KEY]: key, [HEATMAP_VALUE_KEY]: value });
    }
  }
  return cells;
}

// ---------- box plot ----------

export interface FiveNumberSummary {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

/** Quantile by linear interpolation between closest ranks (the spreadsheet PERCENTILE.INC method). */
function quantile(sorted: number[], p: number): number {
  const pos = (sorted.length - 1) * p;
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (pos - lower);
}

export function fiveNumberSummary(values: number[]): FiveNumberSummary | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    min: sorted[0],
    q1: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    q3: quantile(sorted, 0.75),
    max: sorted[sorted.length - 1],
  };
}

/** Data key for one statistic of one y key in the rows produced by boxPlotByCategory. */
export function boxPlotKey(yKey: string, stat: keyof FiveNumberSummary): string {
  return `${yKey}__${stat}`;
}

/**
 * Box plot input: one row per category holding the five-number summary of each
 * y key across that category's rows. Unlike the other charts the rows are NOT
 * summed first: the spread across the repeated rows (for example one row per
 * school per date, or one row per student) is what a box plot shows.
 * Category order is the order of first appearance.
 */
export function boxPlotByCategory(rows: ChartRow[], xKey: string, yKeys: string[]): ChartRow[] {
  if (!xKey || !yKeys.length) return [];
  const groups = new Map<string, Map<string, number[]>>();

  for (const row of rows) {
    const rawX = row[xKey];
    if (rawX === null || rawX === undefined || rawX === "") continue;
    const x = String(rawX);
    let byKey = groups.get(x);
    if (!byKey) {
      byKey = new Map(yKeys.map((key) => [key, [] as number[]]));
      groups.set(x, byKey);
    }
    for (const key of yKeys) {
      const n = toChartNumber(row[key]);
      if (n !== undefined) byKey.get(key)!.push(n);
    }
  }

  return Array.from(groups, ([x, byKey]) => {
    const out: ChartRow = { [xKey]: x };
    for (const key of yKeys) {
      const summary = fiveNumberSummary(byKey.get(key) ?? []);
      if (!summary) continue;
      for (const stat of Object.keys(summary) as (keyof FiveNumberSummary)[]) {
        out[boxPlotKey(key, stat)] = summary[stat];
      }
    }
    return out;
  });
}
