"use client";
// Registers the AG Charts modules + licence for standalone charts on this page
import "@/app/components/providers/AgChartsSetup";
// Registers AG Grid Enterprise modules + licence for this grid (finding P1)
import "@/app/components/providers/AGGridProvider";

import { useCallback, useMemo, useRef, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import { AgCharts } from "ag-charts-react";
import type { AgChartInstance, AgChartOptions } from "ag-charts-community";
import type { ColDef, GetRowIdParams, GridApi, GridReadyEvent, ModelUpdatedEvent, ValueFormatterParams } from "ag-grid-community";
import { BarChart3, Grid3x3, Loader2 } from "lucide-react";
import { useTheme } from "next-themes";
import type { SessionUser } from "@/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { dataGridTheme } from "@/lib/agGridTheme";
import { REPORT_EXCEL_EXPORT_DEFAULTS, REPORT_EXCEL_STYLES, XL_PERCENT } from "@/lib/excelStyles";
import { emptyFilters, gradeChartTitle, gradeRowId, type GradeRow } from "@/lib/gradeDistribution";
import {
  buildGradeBarOptions,
  buildGradeHeatmapOptions,
  gradeChartHeight,
  type GradeChartView,
} from "@/lib/gradeDistributionChart";
import ExportChartButton from "./ExportChartButton";
import SyncGradeDistributionButton from "./SyncGradeDistributionButton";
import GradeDistributionFilterPanel from "./gradeDistribution/GradeDistributionFilterPanel";
import StudentGradesDetail, {
  STUDENT_DETAIL_ROW_HEIGHT,
  StudentDetailFiltersContext,
  type StudentDetailFilters,
} from "./gradeDistribution/StudentGradesDetail";
import { useGradeDistributionFilters, type GradeFilterChoices } from "./gradeDistribution/useGradeDistributionFilters";

interface StudentAttributes {
  ellOptions?: string[];
  specialEdOptions?: string[];
  ardOptions?: string[];
  genderOptions?: string[];
  /** newest first */
  schoolYearOptions?: string[];
  periodOptions?: string[];
  /** terms with grades in each school year */
  termsByYear?: Record<string, string[]>;
  /** school codes that have any grades; when absent, the schools in `data` */
  schoolCodes?: string[];
}

interface GradeDistributionProps {
  /** rows for the default school year and term, for every school the user can see */
  data: GradeRow[];
  activeSchool: string;
  user: SessionUser;
  defaultTerm?: string[];
  studentAttributes?: StudentAttributes;
}

const NO_ATTRIBUTES: StudentAttributes = {};

const orDefault = (values: string[] | undefined, fallback: string[]) => (values && values.length > 0 ? values : fallback);

const wholePercent = (params: ValueFormatterParams<GradeRow, number>) =>
  params.value === null || params.value === undefined ? "0%" : `${params.value.toFixed(0)}%`;
const oneDecimalPercent = (params: ValueFormatterParams<GradeRow, number>) => `${params.value ? params.value.toFixed(1) : 0}%`;

const PERCENT_FIELDS = ["aPercent", "bPercent", "cPercent", "dPercent", "fPercent", "otherPercent"];

const dimension = (field: keyof GradeRow, headerName: string, extra: ColDef<GradeRow> = {}): ColDef<GradeRow> => ({
  field,
  headerName,
  flex: 1,
  pivot: true,
  enableRowGroup: true,
  ...extra,
});

const percent = (field: keyof GradeRow, headerName: string, extra: ColDef<GradeRow> = {}): ColDef<GradeRow> => ({
  field,
  headerName,
  type: "numericColumn",
  cellClass: ["ag-right-aligned-cell", XL_PERCENT],
  valueFormatter: wholePercent,
  filter: "agNumberColumnFilter",
  flex: 1,
  pivot: true,
  enableRowGroup: true,
  enableValue: true,
  ...extra,
});

const COLUMN_DEFS: ColDef<GradeRow>[] = [
  dimension("sc", "School", { flex: 2 }),
  dimension("tn", "Teacher Number", { flex: 2, hide: true }),
  // the expand arrow for the student list sits on the teacher's name
  dimension("teacherName", "Teacher", { flex: 2, cellRenderer: "agGroupCellRenderer" }),
  dimension("department", "Department"),
  dimension("term", "Term"),
  dimension("courseTitle", "Course", { flex: 1.5 }),
  percent("aPercent", "A%"),
  percent("bPercent", "B%"),
  percent("cPercent", "C%"),
  percent("dPercent", "D%"),
  percent("fPercent", "F%"),
  percent("otherPercent", "Other %", { valueFormatter: oneDecimalPercent, floatingFilter: false }),
  {
    field: "totalGrades",
    headerName: "Total",
    type: "numericColumn",
    filter: "agNumberColumnFilter",
    flex: 1,
    pivot: true,
    enableRowGroup: true,
    enableValue: true,
  },
];

const DEFAULT_COL_DEF: ColDef = { resizable: true, sortable: true, filter: true, floatingFilter: true, minWidth: 100 };

const getRowId = (params: GetRowIdParams<GradeRow>) => gradeRowId(params.data);

const today = () => new Date().toISOString().split("T")[0];

const GradeDistribution = ({ data: initialData, activeSchool, user, defaultTerm = [], studentAttributes = NO_ATTRIBUTES }: GradeDistributionProps) => {
  const { resolvedTheme } = useTheme();
  const chartRef = useRef<AgChartInstance>(null);
  const [gridApi, setGridApi] = useState<GridApi<GradeRow> | null>(null);
  const [chartView, setChartView] = useState<GradeChartView>("bars");

  // What the dropdowns offer. The props are stable for the life of the page.
  const choices = useMemo<GradeFilterChoices>(() => {
    const withGrades = new Set(studentAttributes.schoolCodes ?? (initialData ?? []).map((row) => String(row.sc)));
    return {
      schoolYears: studentAttributes.schoolYearOptions ?? [],
      termsByYear: studentAttributes.termsByYear,
      schools: user.UserSchool.filter((link) => withGrades.has(link.school.sc)).map((link) => ({
        id: link.school.sc,
        label: link.school.name,
        logo: link.school.logo ?? undefined,
      })),
      periods: studentAttributes.periodOptions ?? [],
      gender: orDefault(studentAttributes.genderOptions, ["M", "F"]),
      ell: orDefault(studentAttributes.ellOptions, ["Y", "N"]),
      specialEd: orDefault(studentAttributes.specialEdOptions, ["Y", "N"]),
      ard: orDefault(studentAttributes.ardOptions, ["Y", "N"]),
    };
  }, [studentAttributes, initialData, user.UserSchool]);

  // Start on the newest school year, the default term and the school picked in the header
  const [initialFilters] = useState(() =>
    emptyFilters({
      schoolYear: (studentAttributes.schoolYearOptions ?? []).slice(0, 1),
      terms: defaultTerm,
      schools: activeSchool && activeSchool !== "0" ? [activeSchool] : [],
    })
  );

  const { filters, setFilter, resetFilters, items, rows, isFetching, canPickCourses, isReady } = useGradeDistributionFilters({
    initialRows: initialData ?? [],
    initialFilters,
    choices,
  });

  // The chart follows the grid: the rows left after the grid's own column filters, in
  // its sort order. Until the grid has reported for the current rows, chart them all.
  const [gridView, setGridView] = useState<{ source: GradeRow[]; rows: GradeRow[] } | null>(null);
  const chartRows = gridView && gridView.source === rows ? gridView.rows : rows;

  const onModelUpdated = useCallback(
    (event: ModelUpdatedEvent<GradeRow>) => {
      const shown: GradeRow[] = [];
      event.api.forEachNodeAfterFilterAndSort((node) => {
        // group and detail rows carry no data of their own
        if (node.data && !node.detail) shown.push(node.data);
      });
      setGridView((current) =>
        current && current.source === rows && sameRows(current.rows, shown) ? current : { source: rows, rows: shown }
      );
    },
    [rows]
  );

  const chartOptions = useMemo(() => {
    const input = { rows: chartRows, title: gradeChartTitle(filters), theme: resolvedTheme };
    return chartView === "heatmap" ? buildGradeHeatmapOptions(input) : buildGradeBarOptions(input);
  }, [chartRows, filters, resolvedTheme, chartView]);

  // The student filters reach the expanded rows through context, so a row that is
  // already open re-queries when one of them changes
  const studentFilters = useMemo(
    (): StudentDetailFilters => ({
      gender: filters.gender[0],
      ell: filters.ell[0],
      specialEd: filters.specialEd[0],
      ard: filters.ard[0],
      periods: filters.periods.length > 0 ? filters.periods : undefined,
    }),
    [filters.gender, filters.ell, filters.specialEd, filters.ard, filters.periods]
  );

  const onGridReady = useCallback((event: GridReadyEvent<GradeRow>) => setGridApi(event.api), []);
  // the grid is unmounted while there is nothing to show
  const onGridPreDestroyed = useCallback(() => setGridApi(null), []);

  const exportToCSV = useCallback(() => {
    gridApi?.exportDataAsCsv({
      suppressQuotes: true,
      processCellCallback: (params) => {
        if (params.value === null || params.value === undefined) return "";
        if (PERCENT_FIELDS.includes(params.column.getColDef().field ?? "")) return Number(params.value).toFixed(1);
        return String(params.value);
      },
      fileName: `Grade_Distribution_${today()}.csv`,
    });
  }, [gridApi]);

  // Excel export (AG Grid Enterprise): the filtered, sorted rows with styled headers and percents
  const exportToExcel = useCallback(() => {
    gridApi?.exportDataAsExcel({
      ...REPORT_EXCEL_EXPORT_DEFAULTS,
      fileName: `Grade_Distribution_${today()}.xlsx`,
      sheetName: "Grade Distribution",
    });
  }, [gridApi]);

  const handleReset = useCallback(() => {
    resetFilters();
    gridApi?.setFilterModel(null);
  }, [resetFilters, gridApi]);

  const chartHeight = gradeChartHeight(chartView, chartRows.length);

  return (
    <div className="w-full space-y-4 relative">
      {isFetching && (
        <div className="absolute inset-0 bg-background/80 flex items-center justify-center z-50 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading data...</p>
          </div>
        </div>
      )}
      {user.admin && <SyncGradeDistributionButton />}

      <GradeDistributionFilterPanel
        filters={filters}
        items={items}
        onChange={setFilter}
        onReset={handleReset}
        canPickCourses={canPickCourses}
        disabled={isFetching}
        userSchools={user.UserSchool}
      />

      {!isReady ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-center">
              Please select a Term, School, and at least one Course or Teacher to show data
            </CardTitle>
          </CardHeader>
        </Card>
      ) : rows.length === 0 && !isFetching ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-center">No grades match these filters</CardTitle>
          </CardHeader>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Grade Distribution Chart</CardTitle>
              <div className="flex flex-wrap items-center gap-2 mb-4 w-full">
                <ExportChartButton
                  chartRef={chartRef}
                  filename={`grade distribution${filters.courses.length > 0 ? " - " : ""}${filters.courses.join("-")} - ${
                    filters.terms.join("-") || "all"
                  }`}
                  disabled={isFetching || chartRows.length === 0}
                />
                <div className="ml-auto flex items-center gap-1" role="group" aria-label="Chart view">
                  <Button
                    size="sm"
                    variant={chartView === "bars" ? "default" : "outline"}
                    aria-pressed={chartView === "bars"}
                    onClick={() => setChartView("bars")}
                  >
                    <BarChart3 className="h-4 w-4 mr-2" />
                    Bars
                  </Button>
                  <Button
                    size="sm"
                    variant={chartView === "heatmap" ? "default" : "outline"}
                    aria-pressed={chartView === "heatmap"}
                    onClick={() => setChartView("heatmap")}
                  >
                    <Grid3x3 className="h-4 w-4 mr-2" />
                    Heatmap
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="relative" style={{ height: chartHeight }}>
                <AgCharts
                  // a different chart type is a different chart, not an update of the old one
                  key={chartView}
                  options={chartOptions as unknown as AgChartOptions}
                  ref={chartRef}
                  style={{ width: "100%", height: "100%" }}
                />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Grade Distribution Data</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={exportToCSV} disabled={isFetching || rows.length === 0}>
                  Export to CSV
                </Button>
                <Button variant="outline" onClick={exportToExcel} disabled={isFetching || rows.length === 0}>
                  Export to Excel
                </Button>
                <span className="text-sm text-muted-foreground">Expand a teacher to see their students.</span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[600px] w-full relative">
                <StudentDetailFiltersContext.Provider value={studentFilters}>
                <AgGridReact<GradeRow>
                  theme={dataGridTheme(resolvedTheme)}
                  rowData={rows}
                  getRowId={getRowId}
                  columnDefs={COLUMN_DEFS}
                  defaultColDef={DEFAULT_COL_DEF}
                  onGridReady={onGridReady}
                  onGridPreDestroyed={onGridPreDestroyed}
                  onModelUpdated={onModelUpdated}
                  animateRows={true}
                  enableCharts={true}
                  cellSelection={true}
                  pivotPanelShow="onlyWhenPivoting"
                  masterDetail={true}
                  detailCellRenderer={StudentGradesDetail}
                  detailRowHeight={STUDENT_DETAIL_ROW_HEIGHT}
                  excelStyles={REPORT_EXCEL_STYLES}
                  defaultExcelExportParams={REPORT_EXCEL_EXPORT_DEFAULTS}
                />
                </StudentDetailFiltersContext.Provider>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

function sameRows(a: GradeRow[], b: GradeRow[]): boolean {
  return a.length === b.length && a.every((row, index) => row === b[index]);
}

export default GradeDistribution;
