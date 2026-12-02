"use client";

/**
 * Shared report grid (finding U1): the canonical AG Grid configuration for
 * tabular report output. Owns column inference (NULL-safe numeric typing,
 * number/percent formatting, student-id links), the Enterprise side bar and
 * status bar, theme switching, and the per-report saved layout (columns, sort,
 * grouping and pivot; see lib/reportGridState).
 *
 * Row-derived state (selection, filtered rows) is reported to the parent so
 * quick stats, charts and the totals footer can be computed there.
 */
import "@/app/components/providers/AGGridProvider";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { StudentLink } from "@/app/components/StudentPanel";
import { useTheme } from "next-themes";
import { AgGridReact } from "ag-grid-react";
import { multiRowSelection, selectionColumnDef } from "@/lib/agGridSelection";
import type { ColDef, GridApi, GridReadyEvent, GridState, StateUpdatedEvent } from "ag-grid-community";
import { dataGridTheme } from "@/lib/agGridTheme";
import { inferNumericColumn } from "@/lib/reportTotals";
import { REPORT_EXCEL_EXPORT_DEFAULTS, REPORT_EXCEL_STYLES, XL_TOTALS, numberExcelClass } from "@/lib/excelStyles";
import {
  initialStateFromStored,
  parseStoredLayout,
  serializeLayout,
  shouldPersist,
  type ParsedLayout,
} from "@/lib/reportGridState";
import { gridStateForView, type SavedViewState } from "@/lib/reportViews";

// ---------- cell rendering ----------

/** Thousands separators; "%" columns get one decimal and a % sign. Display only. */
export function formatNumberCell(value: unknown, percent: boolean): string {
  if (value === null || value === undefined || value === "") return "";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (percent) {
    return `${n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/** Links an `id` column to the student (side panel, or page) when the row carries a school code. */
const IdCellRenderer = (props: any) => {
  const sc = props.data?.sc || props.data?.SC || "";
  const value = props.value || "";

  // pinned totals row, group rows and aggregates never link anywhere
  if (props.node.rowPinned || props.node.group || props.node.aggData) {
    const displayValue = props.value?.value || props.value || "";
    return <div>{displayValue}</div>;
  }

  if (!sc) return <div>{value}</div>;

  return (
    // a plain click opens the student side panel; the link itself goes to the student page
    <StudentLink sc={sc} id={value} />
  );
};

/** Column definitions inferred from the rows (types from the first non-null value in up to 50 rows). */
export function buildReportColumnDefs(rows: any[], hiddenColumns: string[] = []): ColDef[] {
  if (!rows || rows.length === 0) return [];

  const first = rows[0];
  const dataCols: ColDef[] = Object.keys(first).map((key) => {
    const baseCol: ColDef = {
      field: key,
      headerName: key,
      hide: hiddenColumns.includes(key.toUpperCase()),
    };

    if (key.toLowerCase() === "id" && ("sc" in first || "SC" in first)) {
      return { ...baseCol, cellRenderer: IdCellRenderer };
    }

    if (["dt", "date", "day"].includes(key.toLowerCase())) {
      return {
        ...baseCol,
        filter: "agDateColumnFilter",
        filterParams: { buttons: ["apply", "reset"], closeOnApply: true },
      };
    }

    if (inferNumericColumn(rows, key)) {
      const isPercent = key.includes("%");
      return {
        ...baseCol,
        filter: "agNumberColumnFilter",
        filterParams: { buttons: ["apply", "reset"], closeOnApply: true },
        enableValue: true,
        allowedAggFuncs: ["sum", "avg", "count", "min", "max", "first", "last"],
        valueFormatter: (params) => formatNumberCell(params.value, isPercent),
        useValueFormatterForExport: false,
        type: "rightAligned",
        // the explicit cellClass replaces the one from the rightAligned type, so repeat it;
        // the second class picks the Excel number format (lib/excelStyles)
        cellClass: ["ag-right-aligned-cell", numberExcelClass(rows, key, isPercent)],
      };
    }

    return baseCol;
  });

  return dataCols;
}

// ---------- export helpers ----------

function exportFileName(name: string, ext: string): string {
  return `${name.replace(/[^a-z0-9]/gi, "_")}_${new Date().toISOString().split("T")[0]}.${ext}`;
}

export function exportGridCsv(api: GridApi, name: string, onlySelected: boolean): void {
  api.exportDataAsCsv({ onlySelected, fileName: exportFileName(name, "csv") });
}

/**
 * Excel export is an AG Grid Enterprise feature (already licensed). Header, number
 * and totals styling comes from the grid's excelStyles (lib/excelStyles).
 */
export function exportGridExcel(api: GridApi, name: string, onlySelected: boolean): void {
  api.exportDataAsExcel({
    ...REPORT_EXCEL_EXPORT_DEFAULTS,
    onlySelected,
    fileName: exportFileName(name, "xlsx"),
    sheetName: "Report",
  });
}

// ---------- grid ----------

const defaultColDef: ColDef = {
  sortable: true,
  resizable: true,
  filter: true,
  floatingFilter: true,
  flex: 1,
  minWidth: 100,
  enableValue: true,
  enableRowGroup: true,
  enablePivot: true,
  // bold, ruled totals row in Excel exports
  cellClassRules: { [XL_TOTALS]: (params) => params.node.rowPinned === "bottom" },
};

const statusBar = {
  statusPanels: [
    { statusPanel: "agTotalAndFilteredRowCountComponent", align: "left" as const },
    { statusPanel: "agSelectedRowCountComponent", align: "left" as const },
    {
      statusPanel: "agAggregationComponent",
      align: "right" as const,
      statusPanelParams: { aggFuncs: ["count", "sum", "avg", "min", "max"] },
    },
  ],
};

const sideBar = {
  toolPanels: [
    {
      id: "columns",
      labelDefault: "Columns",
      labelKey: "columns",
      iconKey: "columns",
      toolPanel: "agColumnsToolPanel",
      toolPanelParams: {
        suppressRowGroups: false,
        suppressValues: false,
        suppressPivots: false,
        suppressPivotMode: false,
      },
    },
    {
      id: "filters",
      labelDefault: "Filters",
      labelKey: "filters",
      iconKey: "filter",
      toolPanel: "agFiltersToolPanel",
    },
  ],
  defaultToolPanel: "",
  position: "right" as const,
};

// ---------- saved layout (lib/reportGridState) ----------

function readStoredLayout(key: string | undefined): ParsedLayout | null {
  if (!key || typeof window === "undefined") return null;
  try {
    return parseStoredLayout(localStorage.getItem(key));
  } catch {
    return null; // storage unavailable
  }
}

function hiddenByDefinition(columnDefs: ColDef[]): string[] {
  return columnDefs.filter((c) => c.hide && c.field).map((c) => c.field as string);
}

// Stable default so column defs are not rebuilt on every render
const NO_HIDDEN_COLUMNS: string[] = [];

export interface ReportDataGridHandle {
  /** Forget the saved layout for this report: columns, sort, grouping and pivot go back to the report's defaults. */
  resetLayout(): void;
  getApi(): GridApi | null;
  /** What the grid shows now, for saving as a view (lib/reportViews); null before the grid is ready. */
  getViewSource(): { gridState: GridState; defHidden: string[] } | null;
  /** Show a saved view: its layout and its filters. It also becomes the remembered layout. Returns false with no grid. */
  applyView(view: SavedViewState): boolean;
}

export interface ReportDataGridProps {
  rows: any[];
  /** upper-cased column names to hide */
  hiddenColumns?: string[];
  pinnedBottomRowData?: any[];
  /** localStorage key for the saved layout (columns, sort, grouping, pivot); omit to disable */
  storageKey?: string;
  paginationPageSize?: number;
  onGridReady?: (api: GridApi) => void;
  onSelectionChanged?: (rows: any[]) => void;
  onFilteredRowsChanged?: (rows: any[]) => void;
}

const ReportDataGrid = forwardRef<ReportDataGridHandle, ReportDataGridProps>(function ReportDataGrid(
  {
    rows,
    hiddenColumns = NO_HIDDEN_COLUMNS,
    pinnedBottomRowData,
    storageKey,
    paginationPageSize = 50,
    onGridReady,
    onSelectionChanged,
    onFilteredRowsChanged,
  },
  ref
) {
  const { resolvedTheme } = useTheme();
  const apiRef = useRef<GridApi | null>(null);
  const [api, setApi] = useState<GridApi | null>(null);

  const gridTheme = dataGridTheme(resolvedTheme);

  const columnDefs = useMemo(() => buildReportColumnDefs(rows, hiddenColumns), [rows, hiddenColumns]);

  // Columns the report definition hides, kept current for the save handler
  const defHiddenRef = useRef<string[]>([]);
  useEffect(() => {
    defHiddenRef.current = hiddenByDefinition(columnDefs);
  }, [columnDefs]);

  // The saved layout is read once per report. AG Grid only reads `initialState`
  // when the grid is created, and the grid is re-created when storageKey changes
  // (see `key` below), so this is deliberately not recomputed when columns change.
  const savedLayout = useMemo(() => {
    const parsed = readStoredLayout(storageKey);
    if (!parsed) return null;
    if (parsed.kind === "legacy") return parsed;
    return {
      kind: "state" as const,
      initialState: initialStateFromStored(parsed.stored, hiddenByDefinition(columnDefs)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const emitFilteredRows = useCallback(
    (gridApi: GridApi) => {
      if (!onFilteredRowsChanged) return;
      const visible: any[] = [];
      gridApi.forEachNodeAfterFilterAndSort((node) => {
        if (node.data) visible.push(node.data);
      });
      onFilteredRowsChanged(visible);
    },
    [onFilteredRowsChanged]
  );

  const persistLayout = useCallback(
    (event: StateUpdatedEvent) => {
      if (!storageKey || !shouldPersist(event.sources)) return;
      try {
        localStorage.setItem(storageKey, serializeLayout(event.state, defHiddenRef.current));
      } catch {
        // storage unavailable; the layout simply is not remembered
      }
    },
    [storageKey]
  );

  const handleGridReady = useCallback(
    (event: GridReadyEvent) => {
      apiRef.current = event.api;
      setApi(event.api);
      if (savedLayout?.kind === "legacy") {
        // Layout saved before Grid State was used: a bare column-state array. It is
        // rewritten in the new format by persistLayout on the next layout change.
        event.api.applyColumnState({ state: savedLayout.columnState, applyOrder: true });
      } else if (!savedLayout) {
        event.api.sizeColumnsToFit();
      }
      onGridReady?.(event.api);
    },
    [onGridReady, savedLayout]
  );

  useImperativeHandle(
    ref,
    () => ({
      resetLayout() {
        const gridApi = apiRef.current;
        if (storageKey) {
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // ignore
          }
        }
        if (gridApi) {
          // back to the column definitions: order, widths, visibility, sort, grouping, aggregation
          gridApi.setGridOption("pivotMode", false);
          gridApi.resetColumnState();
          gridApi.sizeColumnsToFit();
        }
      },
      getApi: () => apiRef.current,
      getViewSource() {
        const gridApi = apiRef.current;
        if (!gridApi || gridApi.isDestroyed()) return null;
        return { gridState: gridApi.getState(), defHidden: [...defHiddenRef.current] };
      },
      applyView(view) {
        const gridApi = apiRef.current;
        if (!gridApi || gridApi.isDestroyed()) return false;
        // setState replaces the state: a view saved without filters clears the current ones
        const state = gridStateForView(view, defHiddenRef.current);
        gridApi.setState(state);
        if (storageKey) {
          try {
            localStorage.setItem(storageKey, serializeLayout(state, defHiddenRef.current));
          } catch {
            // storage unavailable; the view is still applied
          }
        }
        return true;
      },
    }),
    [storageKey]
  );

  // New rows (e.g. after a refresh) reset the derived filtered set
  useEffect(() => {
    if (api) emitFilteredRows(api);
  }, [api, rows, emitFilteredRows]);

  return (
    <AgGridReact
      // a different report gets a fresh grid, so its own saved layout is applied
      key={storageKey ?? "unsaved"}
      theme={gridTheme}
      rowData={rows}
      pinnedBottomRowData={pinnedBottomRowData}
      columnDefs={columnDefs}
      defaultColDef={defaultColDef}
      initialState={savedLayout?.kind === "state" ? savedLayout.initialState : undefined}
      onStateUpdated={persistLayout}
      onGridReady={handleGridReady}
      rowSelection={multiRowSelection()}
      selectionColumnDef={selectionColumnDef}
      onSelectionChanged={(e) => onSelectionChanged?.(e.api.getSelectedRows())}
      onFilterChanged={(e) => emitFilteredRows(e.api)}
      onSortChanged={(e) => emitFilteredRows(e.api)}
      enableCellTextSelection
      pagination
      paginationPageSize={paginationPageSize}
      paginationPageSizeSelector={[25, 50, 100, 500]}
      animateRows
      sideBar={sideBar}
      statusBar={statusBar}
      enableCharts={true}
      cellSelection={true}
      excelStyles={REPORT_EXCEL_STYLES}
      defaultExcelExportParams={REPORT_EXCEL_EXPORT_DEFAULTS}
    />
  );
});

export default ReportDataGrid;
