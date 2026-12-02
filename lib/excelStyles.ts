/**
 * Excel export styling shared by the report grids (AG Grid Enterprise
 * `excelStyles`). A style applies to every exported cell whose column carries
 * a cell class with the same id, so the ids below double as cell class names.
 * Raw values are exported; these styles only control how Excel displays them.
 */
import type { ExcelExportParams, ExcelStyle } from "ag-grid-community";

export const XL_INTEGER = "xlInteger";
export const XL_DECIMAL = "xlDecimal";
export const XL_PERCENT = "xlPercent";
export const XL_TOTALS = "xlTotals";

const RULE = { color: "#9CA3AF", lineStyle: "Continuous", weight: 1 } as const;

export const REPORT_EXCEL_STYLES: ExcelStyle[] = [
  {
    // built-in id: every header cell
    id: "header",
    font: { bold: true },
    interior: { color: "#E5E7EB", pattern: "Solid" },
    borders: { borderBottom: RULE },
    alignment: { vertical: "Center", wrapText: true },
  },
  { id: XL_INTEGER, numberFormat: { format: "#,##0" } },
  { id: XL_DECIMAL, numberFormat: { format: "#,##0.00" } },
  // values are already percentages (87.5 means 87.5%), so the sign is literal
  { id: XL_PERCENT, numberFormat: { format: '#,##0.0"%"' } },
  // pinned totals row
  { id: XL_TOTALS, font: { bold: true }, borders: { borderTop: RULE } },
];

/** Applied to toolbar exports and to the grid's own right-click export. */
export const REPORT_EXCEL_EXPORT_DEFAULTS: ExcelExportParams = {
  freezeRows: "headers",
  headerRowHeight: 22,
};

/**
 * Excel number class for a numeric column: percent columns get one decimal and
 * a % sign, columns holding only whole numbers get no decimals, anything else two.
 */
export function numberExcelClass(
  rows: ReadonlyArray<Record<string, unknown>>,
  column: string,
  isPercent: boolean
): string {
  if (isPercent) return XL_PERCENT;
  for (const row of rows.slice(0, 200)) {
    const v = row[column];
    if (typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)) return XL_DECIMAL;
  }
  return XL_INTEGER;
}
