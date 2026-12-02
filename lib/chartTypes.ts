/**
 * Chart types a report can be saved with (Query.chartTypeKey, a free string)
 * and that lib/chartOptions can build. One list for the add form, the edit
 * dialog and the report page's chart type switcher.
 *
 * heatmap and box-plot are AG Charts Enterprise series.
 */
export interface ChartTypeOption {
  value: string;
  label: string;
  /** one line for the pickers on how the report's x / y columns are used */
  hint: string;
}

export const CHART_TYPES: readonly ChartTypeOption[] = [
  { value: "bar", label: "Bar", hint: "One bar per X value for each Y column" },
  { value: "line", label: "Line", hint: "One line per Y column" },
  { value: "area", label: "Area", hint: "One filled area per Y column" },
  { value: "pie", label: "Pie", hint: "Share of the first Y column per X value" },
  { value: "donut", label: "Donut", hint: "Pie with a hollow centre" },
  { value: "heatmap", label: "Heatmap", hint: "Grid of X values by Y columns, coloured by value" },
  { value: "box-plot", label: "Box plot", hint: "Spread of each Y column across the rows of each X value" },
];

export function chartTypeLabel(value: string | null | undefined): string {
  if (!value) return "";
  return CHART_TYPES.find((t) => t.value === value.toLowerCase())?.label ?? value;
}

/**
 * Options for a picker. A report saved with a type that is no longer offered
 * (scatter and bubble were listed before) keeps that value selectable so
 * editing the report does not silently change its chart.
 */
export function chartTypeOptions(current?: string | null): ChartTypeOption[] {
  const options = [...CHART_TYPES];
  const value = current?.toLowerCase();
  if (value && !options.some((t) => t.value === value)) {
    options.push({ value, label: value, hint: "Saved on this report" });
  }
  return options;
}
