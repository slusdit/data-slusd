/**
 * The one builder for standalone AG Charts options (dashboard favourite cards
 * and the saved-report chart tab). Pure: rows in, options out.
 *
 * District-wide reports return one row per school per category, so rows are
 * summed per x value first (see lib/chartData) to give one point per category.
 */
import { aggregateByCategory, type ChartRow } from "./chartData";

export interface BuildChartOptionsInput {
  /** rows to chart; the caller picks selected vs filtered vs all rows */
  rows: ChartRow[] | null | undefined;
  title?: string | null;
  xKey?: string | null;
  /** comma-separated column names, as stored on Query.chartYKey */
  yKey?: string | null;
  /** bar | line | area | pie | donut (other AG Charts cartesian types pass through) */
  type?: string | null;
  stacked?: boolean | null;
  /** next-themes resolved theme */
  theme?: string;
  height?: number;
  /** show the chart title (never shown on compact charts: the card header has it) */
  showTitle?: boolean;
}

/** Charts shorter than this are dashboard cards and get the compact layout. */
const COMPACT_BELOW_PX = 300;
const DEFAULT_X_KEY = "SC";
const BASE_THEME = "ag-polychroma";

export function parseYKeys(yKey: string | null | undefined): string[] {
  return (yKey ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

/** Shorten school names and ISO dates; optionally truncate anything still long. */
export function abbreviateLabel(label: string, truncate = false): string {
  if (!label || typeof label !== "string") return label;

  if (label.startsWith("SLVA")) {
    if (label.includes("Elementary")) return "SLVA-E";
    if (label.includes("Middle")) return "SLVA-M";
    if (label.includes("High")) return "SLVA-H";
  }

  // "2024-01-15" -> "1/15"
  const dateMatch = label.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (dateMatch) {
    return `${parseInt(dateMatch[1])}/${parseInt(dateMatch[2])}`;
  }

  if (truncate && label.length > 12) {
    return label.substring(0, 10) + "...";
  }

  return label;
}

export function formatAxisNumber(value: number): string | number {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
  return value;
}

export function buildChartOptions({
  rows,
  title,
  xKey,
  yKey,
  type,
  stacked,
  theme,
  height,
  showTitle = true,
}: BuildChartOptionsInput) {
  const seriesType = (type || "bar").toLowerCase();
  const isPie = seriesType === "pie" || seriesType === "donut";
  const isCompact = height !== undefined && height < COMPACT_BELOW_PX;
  const yKeys = parseYKeys(yKey);
  const categoryKey = xKey || DEFAULT_X_KEY;

  const aggregated = xKey && rows ? aggregateByCategory(rows, xKey, yKeys) : rows ?? [];
  const data = xKey
    ? aggregated.map((row) => ({
        ...row,
        [xKey]: abbreviateLabel(String(row[xKey] || ""), isCompact),
      }))
    : aggregated;

  const base = {
    // without an explicit height AG Charts fills its container
    ...(height !== undefined ? { height } : {}),
    ...(showTitle && !isCompact ? { title: { text: title || "Data Chart", fontSize: 16 } } : {}),
    theme: theme === "dark" ? `${BASE_THEME}-dark` : BASE_THEME,
    data,
  };

  const legendItem = {
    label: { fontSize: isCompact ? 9 : 11 },
    marker: { size: isCompact ? 8 : 12 },
  };

  if (isPie) {
    return {
      ...base,
      series: [
        {
          type: "pie",
          angleKey: yKeys[0] || "value",
          legendItemKey: categoryKey,
          innerRadiusRatio: seriesType === "donut" ? 0.5 : 0,
        },
      ],
      legend: { position: "right" as const, item: legendItem, ...(isCompact ? { spacing: 4 } : {}) },
    };
  }

  return {
    ...base,
    padding: isCompact
      ? { top: 5, right: 10, bottom: 5, left: 35 }
      : { top: 20, right: 30, bottom: 40, left: 50 },
    series: yKeys.map((key) => ({
      type: seriesType,
      xKey: categoryKey,
      yKey: key,
      yName: key,
      stacked: stacked === true,
      // cornerRadius is a bar-series option only (AG Charts 14 warns otherwise)
      ...(seriesType === "bar" ? { cornerRadius: isCompact ? 3 : 4 } : {}),
    })),
    // AG Charts 14: axes are keyed by `x` / `y`, not an array
    axes: {
      x: {
        type: "category",
        position: "bottom",
        // no rotation: labels are abbreviated instead
        label: { rotation: 0, fontSize: isCompact ? 9 : 11 },
      },
      y: {
        type: "number",
        position: "left",
        label: {
          fontSize: isCompact ? 9 : 11,
          formatter: (params: { value: number }) => formatAxisNumber(params.value),
        },
      },
    },
    legend: {
      enabled: yKeys.length > 1,
      position: isCompact ? ("right" as const) : ("bottom" as const),
      item: legendItem,
      ...(isCompact ? { spacing: 4 } : {}),
    },
  };
}
