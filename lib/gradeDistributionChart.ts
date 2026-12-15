// AG Charts options for the grade distribution page: stacked bars per teacher, or a
// heatmap of teacher by grade. Report charts use lib/chartOptions instead; this page
// has its own because its chart has a fixed shape (A to F shares of one row).
import {
  GRADE_BANDS,
  bandCount,
  bandPercent,
  gradeHeatmapCells,
  gradeRowLabels,
  type GradeBandKey,
  type GradeHeatmapCell,
  type GradeRow,
} from "./gradeDistribution";

export type GradeChartView = "bars" | "heatmap";

/** Fill per grade band: blues for A and B through to red for F, grey for other marks. */
const BAND_FILL: Record<GradeBandKey, string> = {
  a: "#2E86C1",
  b: "#5DADE2",
  c: "#F4D03F",
  d: "#E67E22",
  f: "#C0392B",
  other: "#7F8C8D",
};

/** Bottom to top in the stack: other marks, then F up to A. */
const STACK_ORDER: GradeBandKey[] = ["other", "f", "d", "c", "b", "a"];

/**
 * Heatmap colour runs from the chart surface (0%) to a strong blue (top of scale), one hue,
 * so a darker cell in light mode / brighter cell in dark mode always means more.
 */
const HEATMAP_RANGE = {
  light: ["#EEF5FB", "#1B4F72"],
  dark: ["#1C2733", "#6CB6EA"],
};

const BAR_LABEL_KEY = "__label";

type Input = {
  rows: GradeRow[];
  title: string;
  /** next-themes resolved theme */
  theme?: string;
};

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const tooltipLine = (label: string, value: string) =>
  `<div style="display:flex;justify-content:space-between;gap:16px;margin-bottom:4px;"><span>${escapeHtml(
    label
  )}</span><span>${escapeHtml(value)}</span></div>`;

// the chart sits on a card; the library's own background is a different shade
const CARD_BACKGROUND = { visible: false };
const baseTheme = (theme?: string) => (theme === "dark" ? "ag-sheets-dark" : "ag-sheets");

export function buildGradeBarOptions({ rows, title, theme }: Input) {
  const labels = gradeRowLabels(rows);
  const data = rows.map((row, index) => ({ ...row, [BAR_LABEL_KEY]: labels[index] }));
  const bandLabel = Object.fromEntries(GRADE_BANDS.map((band) => [band.key, band.label])) as Record<GradeBandKey, string>;

  return {
    title: { text: title },
    data,
    background: CARD_BACKGROUND,
    theme: {
      baseTheme: baseTheme(theme),
      palette: { fills: STACK_ORDER.map((band) => BAND_FILL[band]), strokes: ["gray"] },
    },
    series: STACK_ORDER.map((band) => ({
      type: "bar",
      xKey: BAR_LABEL_KEY,
      yKey: `${band}Percent`,
      yName: `${bandLabel[band]}%`,
      stacked: true,
      tooltip: {
        renderer: ({ datum }: { datum?: GradeRow }) => {
          if (!datum) return { content: "" };
          return {
            title: `${datum.teacherName} - ${datum.courseTitle || "Unknown Course"}`,
            content:
              tooltipLine(`${bandLabel[band]} share`, `${bandPercent(datum, band).toFixed(1)}%`) +
              tooltipLine(`Students with ${bandLabel[band]}`, String(bandCount(datum, band))) +
              tooltipLine("Total students", String(datum.totalGrades || 0)),
          };
        },
      },
    })),
    // AG Charts 14: axes are keyed by `x` / `y`, not an array
    axes: {
      x: { type: "category", position: "bottom", label: { rotation: 45 } },
      y: {
        type: "number",
        position: "left",
        title: { text: "Grade Distribution (%)" },
        min: 0,
        max: 100,
      },
    },
    legend: { position: "bottom", spacing: 40 },
    // right: room for the last rotated label
    padding: { top: 10, right: 60, bottom: 40, left: 40 },
  };
}

/**
 * Top of the heatmap colour scale. Grade shares rarely pass 50%, so a fixed 0 to 100
 * scale would leave every cell pale; the scale ends at the largest share, rounded up
 * to the next 10 and never below 50, so small charts stay comparable with each other.
 */
export function heatmapScaleMax(cells: GradeHeatmapCell[]): number {
  const max = cells.reduce((m, cell) => Math.max(m, cell.percent), 0);
  return Math.min(100, Math.max(50, Math.ceil(max / 10) * 10));
}

/** Above this many rows the percentages no longer fit inside the cells. */
export const HEATMAP_LABELS_UP_TO_ROWS = 60;

export function buildGradeHeatmapOptions({ rows, title, theme }: Input) {
  const data = gradeHeatmapCells(rows);
  const dark = theme === "dark";

  return {
    title: { text: title },
    data,
    background: CARD_BACKGROUND,
    theme: baseTheme(theme),
    series: [
      {
        type: "heatmap",
        xKey: "grade",
        xName: "Grade",
        yKey: "label",
        yName: "Teacher",
        colorKey: "percent",
        colorName: "% of grades",
        colorScale: {
          fills: (dark ? HEATMAP_RANGE.dark : HEATMAP_RANGE.light).map((color) => ({ color })),
          domain: [0, heatmapScaleMax(data)],
        },
        // gaps between cells in the surface colour
        stroke: dark ? "#192232" : "#ffffff",
        strokeWidth: 2,
        label: {
          enabled: rows.length <= HEATMAP_LABELS_UP_TO_ROWS,
          formatter: ({ datum }: { datum: GradeHeatmapCell }) => `${Math.round(datum.percent)}%`,
        },
        tooltip: {
          renderer: ({ datum }: { datum?: GradeHeatmapCell }) => {
            if (!datum) return { content: "" };
            return {
              title: datum.label,
              content:
                tooltipLine(`${datum.grade} share`, `${datum.percent.toFixed(1)}%`) +
                tooltipLine(`Students with ${datum.grade}`, String(datum.count)) +
                tooltipLine("Total students", String(datum.total)),
            };
          },
        },
      },
    ],
    axes: {
      x: { type: "category", position: "top" },
      y: { type: "category", position: "left" },
    },
    gradientLegend: {
      enabled: true,
      position: "right",
      scale: { label: { formatter: ({ value }: { value: unknown }) => `${Math.round(Number(value))}%` } },
    },
    padding: { top: 10, right: 20, bottom: 20, left: 20 },
  };
}

/** Pixel height that keeps heatmap rows readable; the bar chart keeps a fixed height. */
export function gradeChartHeight(view: GradeChartView, rowCount: number): number {
  if (view === "bars") return 500;
  return Math.max(320, Math.min(1600, 130 + rowCount * 30));
}
