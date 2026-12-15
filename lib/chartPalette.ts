// The colours report and dashboard charts draw their series in.
//
// Eight fixed hues, in a fixed order that keeps neighbouring series apart for people
// with colour-blindness as well as full colour vision, with their own steps for the
// dark surface. The order was checked with the dataviz palette validator against the
// card colours in app/globals.css (light #fcfcfe, dark #1a1c2d), for every starting hue.
//
// A school's charts start at the hue nearest its own colour (lib/schoolThemes
// `chartHue`) and carry on round the same order, so the first series is in the
// school's colour family and the rest stay as distinct as before. The lead is the
// palette's step of that hue, not the school's exact colour: the deep navies and
// maroons schools use are too dark to tell apart as chart series.
export const CHART_HUES = ["blue", "orange", "aqua", "yellow", "magenta", "green", "violet", "red"] as const;
export type ChartHue = (typeof CHART_HUES)[number];

const LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

/** The eight series colours for a mode, starting at `lead` (blue when not given or unknown). */
export function chartPalette(lead: string | null | undefined, mode: string | undefined): string[] {
  const colors = mode === "dark" ? DARK : LIGHT;
  const start = Math.max(0, CHART_HUES.indexOf(lead as ChartHue));
  return colors.map((_, index) => colors[(start + index) % colors.length]);
}

/**
 * The palette for the page being shown: the root layout puts the active school's lead
 * hue on <body data-chart-hue>. Call it where chart options are built (in the browser).
 */
export function pageChartPalette(mode: string | undefined): string[] {
  const lead = typeof document === "undefined" ? null : document.body.dataset.chartHue;
  return chartPalette(lead, mode);
}
