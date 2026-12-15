/**
 * The one builder for standalone AG Charts options (dashboard favourite cards
 * and the saved-report chart tab). Pure: rows in, options out.
 *
 * District-wide reports return one row per school per category, so rows are
 * summed per x value first (see lib/chartData) to give one point per category.
 * The box plot is the exception: it charts the spread across those rows.
 *
 * Full-size charts are interactive (zoom, crosshair, and a navigator when there
 * are many categories). Compact dashboard cards are not: they are too small,
 * and a card that zooms under the pointer is a nuisance.
 */
import {
  HEATMAP_VALUE_KEY,
  HEATMAP_Y_KEY,
  aggregateByCategory,
  boxPlotByCategory,
  boxPlotKey,
  heatmapCells,
  type ChartRow,
} from "./chartData";

export interface BuildChartOptionsInput {
  /** rows to chart; the caller picks selected vs filtered vs all rows */
  rows: ChartRow[] | null | undefined;
  title?: string | null;
  xKey?: string | null;
  /** comma-separated column names, as stored on Query.chartYKey */
  yKey?: string | null;
  /** one of lib/chartTypes (other AG Charts cartesian types pass through) */
  type?: string | null;
  stacked?: boolean | null;
  /** next-themes resolved theme */
  theme?: string;
  /** series colours in order (lib/chartPalette); the chart library's own when left out */
  palette?: string[];
  height?: number;
  /** show the chart title (never shown on compact charts: the card header has it) */
  showTitle?: boolean;
}

/** Charts shorter than this are dashboard cards and get the compact layout. */
const COMPACT_BELOW_PX = 300;
/** Above this many categories a full-size chart gets a navigator under the x axis. */
const NAVIGATOR_ABOVE_CATEGORIES = 15;
const DEFAULT_X_KEY = "SC";
const STACKABLE = new Set(["bar", "line", "area"]);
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

function normalizeType(type: string | null | undefined): string {
  const t = (type || "bar").toLowerCase();
  return t === "boxplot" || t === "box" ? "box-plot" : t;
}

export function buildChartOptions({
  rows,
  title,
  xKey,
  yKey,
  type,
  stacked,
  theme,
  palette,
  height,
  showTitle = true,
}: BuildChartOptionsInput) {
  const seriesType = normalizeType(type);
  const isPie = seriesType === "pie" || seriesType === "donut";
  const isCompact = height !== undefined && height < COMPACT_BELOW_PX;
  const yKeys = parseYKeys(yKey);
  const categoryKey = xKey || DEFAULT_X_KEY;
  const source = rows ?? [];

  const shaped =
    seriesType === "heatmap"
      ? heatmapCells(source, categoryKey, yKeys)
      : seriesType === "box-plot"
        ? boxPlotByCategory(source, categoryKey, yKeys)
        : xKey
          ? aggregateByCategory(source, xKey, yKeys)
          : source;

  const data =
    xKey || seriesType === "heatmap" || seriesType === "box-plot"
      ? shaped.map((row) => ({
          ...row,
          [categoryKey]: abbreviateLabel(String(row[categoryKey] || ""), isCompact),
        }))
      : shaped;

  const baseTheme = theme === "dark" ? `${BASE_THEME}-dark` : BASE_THEME;
  const base = {
    // without an explicit height AG Charts fills its container
    ...(height !== undefined ? { height } : {}),
    ...(showTitle && !isCompact ? { title: { text: title || "Data Chart", fontSize: 16 } } : {}),
    theme: palette?.length ? { baseTheme, palette: { fills: palette, strokes: palette } } : baseTheme,
    // the chart sits on a card; the library's own background is a different shade
    background: { visible: false },
    data,
  };

  const axisFontSize = isCompact ? 9 : 11;
  const legendItem = {
    label: { fontSize: axisFontSize },
    marker: { size: isCompact ? 8 : 12 },
  };

  if (isPie) {
    return {
      ...base,
      series: [
        // AG Charts 14: the hollow centre is its own series type; `innerRadiusRatio`
        // on a pie series is rejected with a warning and the chart stays a full pie
        seriesType === "donut"
          ? { type: "donut", angleKey: yKeys[0] || "value", legendItemKey: categoryKey, innerRadiusRatio: 0.5 }
          : { type: "pie", angleKey: yKeys[0] || "value", legendItemKey: categoryKey },
      ],
      legend: { position: "right" as const, item: legendItem, ...(isCompact ? { spacing: 4 } : {}) },
    };
  }

  const padding = isCompact
    ? { top: 5, right: 10, bottom: 5, left: 35 }
    : { top: 20, right: 30, bottom: 40, left: 50 };

  // no rotation: labels are abbreviated instead
  const categoryAxisX = {
    type: "category",
    position: "bottom",
    label: { rotation: 0, fontSize: axisFontSize },
  };

  if (seriesType === "heatmap") {
    return {
      ...base,
      padding,
      series: [
        {
          type: "heatmap",
          xKey: categoryKey,
          xName: categoryKey,
          yKey: HEATMAP_Y_KEY,
          yName: "Measure",
          colorKey: HEATMAP_VALUE_KEY,
          colorName: "Value",
          // the value in each cell; too cramped on a dashboard card
          label: { enabled: !isCompact },
        },
      ],
      // AG Charts 14: axes are keyed by `x` / `y`, not an array
      axes: {
        x: categoryAxisX,
        y: { type: "category", position: "left", label: { fontSize: axisFontSize } },
      },
      gradientLegend: { enabled: !isCompact, position: "right" as const },
    };
  }

  // Wheel zoom is off so the chart never swallows page scrolling; zoom by
  // dragging a range or with the zoom buttons, double-click to reset.
  const interactive = isCompact
    ? {}
    : {
        zoom: { enabled: true, enableScrolling: false, enableSelecting: true },
        ...(data.length > NAVIGATOR_ABOVE_CATEGORIES ? { navigator: { enabled: true } } : {}),
      };

  const numberAxisY = {
    type: "number",
    position: "left",
    label: {
      fontSize: axisFontSize,
      formatter: (params: { value: number }) => formatAxisNumber(params.value),
    },
    // horizontal read-off line with the value under the pointer
    ...(isCompact ? {} : { crosshair: { enabled: true } }),
  };

  const legend = {
    enabled: yKeys.length > 1,
    position: isCompact ? ("right" as const) : ("bottom" as const),
    item: legendItem,
    ...(isCompact ? { spacing: 4 } : {}),
  };

  const series =
    seriesType === "box-plot"
      ? yKeys.map((key) => ({
          type: "box-plot",
          xKey: categoryKey,
          xName: categoryKey,
          yName: key,
          minKey: boxPlotKey(key, "min"),
          q1Key: boxPlotKey(key, "q1"),
          medianKey: boxPlotKey(key, "median"),
          q3Key: boxPlotKey(key, "q3"),
          maxKey: boxPlotKey(key, "max"),
        }))
      : yKeys.map((key) => ({
          type: seriesType,
          xKey: categoryKey,
          yKey: key,
          yName: key,
          // only these series stack; others (a report saved as scatter) warn about the option
          ...(STACKABLE.has(seriesType) ? { stacked: stacked === true } : {}),
          // cornerRadius is a bar-series option only (AG Charts 14 warns otherwise)
          ...(seriesType === "bar" ? { cornerRadius: isCompact ? 3 : 4 } : {}),
        }));

  return {
    ...base,
    padding,
    series,
    axes: { x: categoryAxisX, y: numberAxisY },
    legend,
    ...interactive,
  };
}
