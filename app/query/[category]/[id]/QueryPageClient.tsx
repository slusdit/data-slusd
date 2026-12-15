"use client";
// Registers the AG Charts modules + licence for standalone charts on this page
import "@/app/components/providers/AgChartsSetup";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AgCharts } from "ag-charts-react";
import type { AgChartInstance } from "ag-charts-community";
import ExportChartButton from "@/app/components/ExportChartButton";
import type { GridApi } from "ag-grid-community";
import { toast } from "sonner";
import FillHeight from "@/app/components/FillHeight";
import ReportDataGrid, {
  ReportDataGridHandle,
  exportGridCsv,
  exportGridExcel,
} from "@/app/components/ReportDataGrid";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BarChart3,
  Table,
  Download,
  ChevronDown,
  AlertCircle,
  FileSpreadsheet,
  FolderOpen,
  LayoutGrid,
  Filter,
  RefreshCw,
  RotateCcw,
  Share2,
  Printer,
  Link as LinkIcon,
  Check,
  Copy,
  LineChart,
  PieChart,
  BarChart,
  TrendingUp,
  Grid3x3,
  ChartCandlestick,
  Calculator,
  MoreHorizontal,
  X,
  Loader2,
} from "lucide-react";

import FavoriteStarSwitch from "@/app/components/FavoriteStarSwitch";
import { SessionUser } from "@/auth";
import { TotalSpec, computeTotalsRow, pickLabelColumn } from "@/lib/reportTotals";
import { buildChartOptions } from "@/lib/chartOptions";
import { chartTypeOptions as listChartTypes } from "@/lib/chartTypes";
import { MAX_ROWS_LABEL } from "@/lib/reportLimits";
import { addToReportHistory, getReportView, saveReportView } from "@/lib/reportHistory";
import { filterChips } from "@/lib/filterSummary";
import PageHeader from "@/app/components/PageHeader";
import EmptyState from "@/app/components/EmptyState";
import ReportCardList from "@/app/components/ReportCardList";
import { useIsMobile } from "@/lib/useIsMobile";
import ReportViewsMenu from "@/app/components/ReportViewsMenu";
import { buildViewState, type ReportViewRow, type SavedViewState } from "@/lib/reportViews";

interface Category {
  id: string;
  label: string;
  value: string;
  roles?: { role: string }[];
}

interface QueryItem {
  id: string;
  name: string;
  description: string | null;
  category: {
    id: string;
    label: string;
    value: string;
  } | null;
}

interface QueryPageClientProps {
  query: {
    id: string;
    name: string;
    description: string | null;
    chart: boolean;
    chartXKey: string | null;
    chartYKey: string | null;
    chartTypeKey: string | null;
    chartStackKey: boolean | null;
    chartSeriesOverride: string | null;
    category: {
      id: string;
      label: string;
      value: string;
    } | null;
  };
  data: any[];
  hiddenColumns: string[];
  user: SessionUser;
  error: string | null;
  urlCategory: string;
  categories: Category[];
  allQueries: QueryItem[];
  /** true when the server dropped rows beyond the MAX_ROWS cap (S13) */
  truncated?: boolean;
  /** parsed Query.totalColumns; empty = no footer */
  totalSpecs?: TotalSpec[];
  /** the signed-in user's saved views of this report, default first */
  views?: ReportViewRow[];
}

// Quick stats interface
interface QuickStats {
  column: string;
  sum: number;
  avg: number;
  min: number;
  max: number;
  count: number;
}

// Icons for the chart type switcher, keyed by lib/chartTypes value
const CHART_TYPE_ICONS: Record<string, typeof BarChart> = {
  bar: BarChart,
  line: LineChart,
  area: TrendingUp,
  pie: PieChart,
  donut: PieChart,
  heatmap: Grid3x3,
  "box-plot": ChartCandlestick,
};

const NO_VIEWS: ReportViewRow[] = [];

export default function QueryPageClient({
  query,
  data,
  hiddenColumns,
  user,
  error,
  urlCategory,
  truncated = false,
  totalSpecs = [],
  views: initialViews = NO_VIEWS,
}: QueryPageClientProps) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const [gridApi, setGridApi] = useState<GridApi | null>(null);
  const [selectedRows, setSelectedRows] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>(data);
  const [activeTab, setActiveTab] = useState(query.chart ? "both" : "table");
  const [descriptionOpen, setDescriptionOpen] = useState(false);

  // New feature states
  const [chartType, setChartType] = useState((query.chartTypeKey || "bar").toLowerCase());
  const [isRefreshing, startRefresh] = useTransition();
  const [linkCopied, setLinkCopied] = useState(false);
  const [showStats, setShowStats] = useState(false);
  // Phone-width screens list the rows as cards unless the table is asked for
  const isMobile = useIsMobile();
  const [mobileView, setMobileView] = useState<"cards" | "table">("cards");
  const showCards = isMobile && mobileView === "cards";
  // column filters set in the grid, shown as chips above it
  const [filterModel, setFilterModel] = useState<Record<string, unknown>>({});
  // when these rows arrived from the server; set on the client so server and browser agree
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  // Record the visit for "recently viewed" (home page)
  useEffect(() => {
    if (query.id && query.name) {
      addToReportHistory({ id: query.id, name: query.name, category: query.category?.value || "uncategorized" });
    }
  }, [query.id, query.name, query.category?.value]);

  // Come back to the tab and chart type this report was left in (this browser only).
  // Read after mount: the server cannot see localStorage, so the first paint uses the defaults.
  useEffect(() => {
    const saved = getReportView(query.id);
    if (saved.tab && query.chart) setActiveTab(saved.tab);
    if (saved.chartType && query.chart) setChartType(saved.chartType);
  }, [query.id, query.chart]);

  const changeTab = useCallback(
    (tab: string) => {
      setActiveTab(tab);
      saveReportView(query.id, { tab });
    },
    [query.id]
  );
  const changeChartType = useCallback(
    (type: string) => {
      setChartType(type);
      saveReportView(query.id, { chartType: type });
    },
    [query.id]
  );

  useEffect(() => {
    setLoadedAt(new Date());
  }, [data]);

  // Calculate quick stats for numeric columns
  const quickStats = useMemo<QuickStats[]>(() => {
    if (!data || data.length === 0) return [];

    const dataToAnalyze = selectedRows.length > 0 ? selectedRows : filteredData;
    const stats: QuickStats[] = [];

    const firstRow = data[0];
    Object.keys(firstRow).forEach((key) => {
      if (typeof firstRow[key] === "number" && !hiddenColumns.includes(key.toUpperCase())) {
        const values = dataToAnalyze.map((row) => row[key]).filter((v) => typeof v === "number");
        if (values.length > 0) {
          stats.push({
            column: key,
            sum: values.reduce((a, b) => a + b, 0),
            avg: values.reduce((a, b) => a + b, 0) / values.length,
            min: Math.min(...values),
            max: Math.max(...values),
            count: values.length,
          });
        }
      }
    });

    return stats;
  }, [data, filteredData, selectedRows, hiddenColumns]);

  // Totals footer (Phase 3). Same row source as quickStats, so it recomputes on
  // filter, sort and selection. A pinned row stays visible on every page and
  // is included in exports, unlike grandTotalRow.
  const pinnedBottomRow = useMemo(() => {
    if (totalSpecs.length === 0 || !data || data.length === 0) return undefined;
    const source = selectedRows.length > 0 ? selectedRows : filteredData;
    const labelColumn = pickLabelColumn(Object.keys(data[0]), totalSpecs, data);
    const row = computeTotalsRow(
      source,
      totalSpecs,
      labelColumn ? { column: labelColumn, text: selectedRows.length > 0 ? "Selected" : "Total" } : undefined
    );
    return row ? [row] : undefined;
  }, [data, filteredData, selectedRows, totalSpecs]);

  // Chart options with dynamic chart type. Charts what the grid shows: the
  // selection if there is one, otherwise the filtered rows.
  const chartOptions = useMemo(() => {
    if (!query.chart || !data?.length) return null;
    return buildChartOptions({
      rows: selectedRows.length ? selectedRows : filteredData,
      title: query.name,
      xKey: query.chartXKey,
      yKey: query.chartYKey,
      type: chartType,
      stacked: query.chartStackKey,
      theme: resolvedTheme,
      height: 400,
    });
  }, [query, data, selectedRows, filteredData, resolvedTheme, chartType]);

  // Export (finding U1): CSV and Excel (Enterprise), selection-aware, with feedback (U7)
  const exportToCSV = useCallback(() => {
    if (!gridApi || gridApi.isDestroyed()) {
      toast.info("Switch to Table to export");
      return;
    }
    exportGridCsv(gridApi, query.name, selectedRows.length > 0);
    toast.success(
      selectedRows.length > 0 ? `Exported ${selectedRows.length} selected rows as CSV` : "Exported CSV"
    );
  }, [gridApi, query.name, selectedRows.length]);

  const exportToExcel = useCallback(() => {
    if (!gridApi || gridApi.isDestroyed()) {
      toast.info("Switch to Table to export");
      return;
    }
    exportGridExcel(gridApi, query.name, selectedRows.length > 0);
    toast.success(
      selectedRows.length > 0 ? `Exported ${selectedRows.length} selected rows as Excel` : "Exported Excel"
    );
  }, [gridApi, query.name, selectedRows.length]);

  // ---- saved views (lib/reportViews): the user's own named arrangements of this report
  const [views, setViews] = useState<ReportViewRow[]>(initialViews);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  // the default view is applied once, when the grid first appears
  const defaultViewApplied = useRef(false);

  const resetLayout = useCallback(() => {
    gridRef.current?.resetLayout();
    setActiveViewId(null);
    toast.success("Layout reset");
  }, []);

  // Print function
  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  // Copy share link
  const copyShareLink = useCallback(() => {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    });
  }, []);

  // Re-run the report on the server; the spinner lasts as long as the request does
  const handleRefresh = useCallback(() => {
    startRefresh(() => router.refresh());
  }, [router]);

  const gridRef = useRef<ReportDataGridHandle>(null);
  // Only one of the Both / Chart tabs is mounted at a time, so one ref covers both.
  const chartRef = useRef<AgChartInstance>(null);
  const showView = useCallback(
    (view: { id: string; name: string; state: SavedViewState }, announce: boolean) => {
      if (!gridRef.current?.applyView(view.state)) {
        if (announce) toast.info("Switch to Table to use a view");
        return;
      }
      if (query.chart && view.state.tab) changeTab(view.state.tab);
      if (query.chart && view.state.chartType) changeChartType(view.state.chartType);
      setActiveViewId(view.id);
      if (announce) toast.success(`Showing "${view.name}"`);
    },
    [query.chart, changeTab, changeChartType]
  );

  const handleGridReady = useCallback(
    (api: GridApi) => {
      setGridApi(api);
      if (defaultViewApplied.current) return;
      defaultViewApplied.current = true;
      const defaultView = initialViews.find((view) => view.isDefault);
      // after the grid has finished setting itself up
      if (defaultView) setTimeout(() => showView(defaultView, false), 0);
    },
    [initialViews, showView]
  );

  const currentViewState = useCallback((): SavedViewState | null => {
    const source = gridRef.current?.getViewSource();
    if (!source) return null;
    return buildViewState(source.gridState, source.defHidden, query.chart ? { tab: activeTab, chartType } : {});
  }, [query.chart, activeTab, chartType]);

  // Keep the filter chips in step with the grid's column filters
  useEffect(() => {
    if (!gridApi) return;
    const sync = () => setFilterModel(gridApi.isDestroyed() ? {} : (gridApi.getFilterModel() ?? {}));
    sync();
    gridApi.addEventListener("filterChanged", sync);
    return () => {
      if (!gridApi.isDestroyed()) gridApi.removeEventListener("filterChanged", sync);
    };
  }, [gridApi]);

  const chips = useMemo(
    () =>
      filterChips(filterModel, (colId) => {
        if (!gridApi || gridApi.isDestroyed()) return undefined;
        const column = gridApi.getColumn(colId);
        return (column && gridApi.getDisplayNameForColumn(column, null)) || undefined;
      }),
    [filterModel, gridApi]
  );

  const clearFilter = useCallback(
    async (colId: string) => {
      if (!gridApi || gridApi.isDestroyed()) return;
      await gridApi.setColumnFilterModel(colId, null);
      gridApi.onFilterChanged();
    },
    [gridApi]
  );
  const clearAllFilters = useCallback(() => {
    if (gridApi && !gridApi.isDestroyed()) gridApi.setFilterModel(null);
  }, [gridApi]);

  // Chart type options: the shared list (lib/chartTypes) plus this report's saved type
  const chartTypeOptions = listChartTypes(query.chartTypeKey).map((opt) => ({
    ...opt,
    icon: CHART_TYPE_ICONS[opt.value] ?? BarChart,
  }));

  // Error state
  if (error) {
    return (
      <div className="w-full py-6">
        <div role="alert" className="flex flex-col items-center justify-center min-h-[400px] text-center">
          <AlertCircle className="h-16 w-16 text-destructive mb-4" />
          <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
          <p className="text-muted-foreground max-w-md mb-4">{error}</p>
          <Button variant="outline" onClick={() => window.location.reload()}>
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  // Nothing came back: say so, and keep the way out (breadcrumb) and the way to retry
  if (!data || data.length === 0) {
    return (
      <div className="w-full py-6">
        <PageHeader
          title={query.name}
          description={query.description || undefined}
          crumbs={
            query.category
              ? [{ label: query.category.label, href: `/query/${encodeURIComponent(query.category.value)}` }]
              : []
          }
          actions={<FavoriteStarSwitch queryId={query.id} user={user} />}
        />
        <EmptyState
          variant="page"
          icon={<FileSpreadsheet />}
          title="This report has no rows right now"
          description="The report ran, but nothing matched for the school and year selected at the top of the page. Try another school or year, or run it again later."
        >
          <Button variant="outline" onClick={handleRefresh} disabled={isRefreshing}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} />
            Run again
          </Button>
        </EmptyState>
      </div>
    );
  }

  // Render grid (finding U1): shared ReportDataGrid. FillHeight gives it the room left in
  // the window, so the grid scrolls and the page does not (70% of the screen on phones).
  const renderGrid = (min: number = 280, gap: number = 26) =>
    showCards ? (
      <ReportCardList rows={data} hiddenColumns={hiddenColumns} totals={pinnedBottomRow?.[0]} />
    ) : (
    <FillHeight min={min} gap={gap} className="w-full">
      <ReportDataGrid
        ref={gridRef}
        rows={data}
        hiddenColumns={hiddenColumns}
        pinnedBottomRowData={pinnedBottomRow}
        storageKey={`report-columns:${query.id}`}
        onGridReady={handleGridReady}
        onSelectionChanged={setSelectedRows}
        onFilteredRowsChanged={setFilteredData}
      />
    </FillHeight>
    );

  // Leaving the table drops its filters and selection, so counts, chart and totals go back to every row
  const chooseMobileView = (view: "cards" | "table") => {
    if (view === "cards") {
      setFilteredData(data);
      setSelectedRows([]);
      setFilterModel({});
    }
    setMobileView(view);
  };

  // Render chart
  const renderChart = (height: number = 400) => (
    // report-chart: moves the zoom buttons to the top-right corner (app/globals.css)
    <div className="report-chart w-full" style={{ height }}>
      {chartOptions && <AgCharts ref={chartRef} options={{ ...(chartOptions as any), height }} />}
    </div>
  );

  return (
    <div className="w-full py-4 space-y-3 print:p-0">
      {/* Print styles */}
      <style jsx global>{`
        @media print {
          .no-print { display: none !important; }
          .print-break { page-break-before: always; }
        }
        /* totals footer row */
        .ag-floating-bottom .ag-cell {
          font-weight: 600;
          border-top: 2px solid var(--ag-border-color, #babfc7);
        }
      `}</style>

      {/* Breadcrumb Navigation */}
      <Breadcrumb className="no-print">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Home</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="/reports">Reports</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          {query.category && (
            <>
              <BreadcrumbItem>
                <BreadcrumbLink href={`/query/${query.category.value}`}>
                  {query.category.label}
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
            </>
          )}
          <BreadcrumbItem>
            <BreadcrumbPage>{query.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {truncated && (
        <div
          role="status"
          className="no-print notice-warning rounded-md border px-4 py-3 text-sm"
        >
          <span className="font-semibold">Showing the first {MAX_ROWS_LABEL} rows.</span> This report
          returned more rows than can be displayed; refine the query or add filters to see a
          smaller set.
        </div>
      )}

      {/* Header: one row. Left: the favourite star, title and counts. Right: one toolbar of
          same-height controls: refresh (showing when the data was loaded), Views, and the rest */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 items-center gap-1">
              <span className="no-print -ml-1.5">
                <FavoriteStarSwitch queryId={query.id} user={user} />
              </span>
              <h1 className="text-2xl font-bold tracking-tight">{query.name}</h1>
            </div>
            <Badge variant="secondary">
              {filteredData.length === data.length
                ? `${data.length.toLocaleString()} rows`
                : `${filteredData.length.toLocaleString()} of ${data.length.toLocaleString()} rows`}
            </Badge>
            {selectedRows.length > 0 && <Badge variant="default">{selectedRows.length} selected</Badge>}
          </div>
          {query.description && (
            <button
              type="button"
              onClick={() => setDescriptionOpen((open) => !open)}
              aria-expanded={descriptionOpen}
              title={descriptionOpen ? "Show less" : "Show the full description"}
              className={`block max-w-3xl text-left text-sm text-muted-foreground hover:text-foreground print:whitespace-normal ${descriptionOpen ? "" : "truncate"}`}
            >
              {query.description}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 no-print">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRefresh}
                disabled={isRefreshing}
                aria-label={loadedAt ? `Refresh data (loaded ${loadedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })})` : "Refresh data"}
                className="h-9 gap-1.5 px-2 font-normal text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                {loadedAt && (
                  <span className="hidden text-xs tabular-nums sm:inline">
                    {loadedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </span>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {loadedAt ? `Data as of ${loadedAt.toLocaleString()}. Click to refresh.` : "Refresh data"}
            </TooltipContent>
          </Tooltip>

          <ReportViewsMenu
            queryId={query.id}
            views={views}
            onViewsChange={setViews}
            activeViewId={activeViewId}
            onActiveViewChange={setActiveViewId}
            onApply={(view) => showView(view, true)}
            getCurrentState={currentViewState}
            readOnlyReason={user.isEmulating ? "Views cannot be changed while emulating another user." : null}
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9" aria-label="More actions" title="Export, print, share and more">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={exportToExcel}>
                <FileSpreadsheet className="h-4 w-4 mr-2" />
                Export Excel {selectedRows.length > 0 && `(${selectedRows.length})`}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={exportToCSV}>
                <Download className="h-4 w-4 mr-2" />
                Export CSV {selectedRows.length > 0 && `(${selectedRows.length})`}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handlePrint}>
                <Printer className="h-4 w-4 mr-2" />
                Print
              </DropdownMenuItem>
              <DropdownMenuItem onClick={copyShareLink}>
                {linkCopied ? <Check className="h-4 w-4 mr-2" /> : <LinkIcon className="h-4 w-4 mr-2" />}
                {linkCopied ? "Copied!" : "Copy link"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {quickStats.length > 0 && (
                <DropdownMenuItem onClick={() => setShowStats(true)}>
                  <Calculator className="h-4 w-4 mr-2" />
                  Quick statistics
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={resetLayout}>
                <RotateCcw className="h-4 w-4 mr-2" />
                Reset layout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Quick statistics, opened from the More menu */}
      <Dialog open={showStats} onOpenChange={setShowStats}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Quick Statistics</DialogTitle>
            <DialogDescription>
              {selectedRows.length > 0
                ? `Statistics for ${selectedRows.length} selected rows`
                : `Statistics for ${filteredData.length} rows`}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 max-h-[60vh] overflow-auto">
            {quickStats.map((stat) => (
              <Card key={stat.column}>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm font-medium">{stat.column}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-5 gap-4 text-sm">
                    {(
                      [
                        ["Sum", stat.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })],
                        ["Average", stat.avg.toLocaleString(undefined, { maximumFractionDigits: 2 })],
                        ["Min", stat.min.toLocaleString(undefined, { maximumFractionDigits: 2 })],
                        ["Max", stat.max.toLocaleString(undefined, { maximumFractionDigits: 2 })],
                        ["Count", stat.count.toLocaleString()],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <p className="text-muted-foreground">{label}</p>
                        <p className="font-medium">{value}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Active column filters */}
      {chips.length > 0 && !showCards && (
        <div className="flex flex-wrap items-center gap-2 no-print" aria-label="Active filters">
          <Filter className="h-4 w-4 text-muted-foreground" />
          {chips.map((chip) => (
            <Badge key={chip.colId} variant="outline" className="gap-1 py-1 font-normal">
              <span className="font-medium">{chip.column}:</span>
              <span className="max-w-[16rem] truncate">{chip.summary}</span>
              <button
                type="button"
                onClick={() => clearFilter(chip.colId)}
                aria-label={`Clear the ${chip.column} filter`}
                className="ml-1 rounded-sm opacity-60 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <Button variant="ghost" size="sm" className="h-7 px-2" onClick={clearAllFilters}>
            Clear all
          </Button>
        </div>
      )}

      {/* Phone-width screens: rows as cards, or the full table */}
      {isMobile && (
        <div role="group" aria-label="Show rows as" className="flex gap-2 no-print">
          <Button
            variant={showCards ? "default" : "outline"}
            size="sm"
            aria-pressed={showCards}
            onClick={() => chooseMobileView("cards")}
          >
            <LayoutGrid className="h-4 w-4 mr-2" />
            Cards
          </Button>
          <Button
            variant={showCards ? "outline" : "default"}
            size="sm"
            aria-pressed={!showCards}
            onClick={() => chooseMobileView("table")}
          >
            <Table className="h-4 w-4 mr-2" />
            Table
          </Button>
        </div>
      )}

      {/* Chart and Table Content */}
      {query.chart ? (
        <Tabs value={activeTab} onValueChange={changeTab}>
          <div className="flex items-center justify-between flex-wrap gap-2 no-print">
            <TabsList>
              <TabsTrigger value="both" className="gap-2">
                <LayoutGrid className="h-4 w-4" />
                Both
              </TabsTrigger>
              <TabsTrigger value="chart" className="gap-2">
                <BarChart3 className="h-4 w-4" />
                Chart
              </TabsTrigger>
              <TabsTrigger value="table" className="gap-2">
                <Table className="h-4 w-4" />
                Table
              </TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              {/* Chart type switcher */}
              {(activeTab === "chart" || activeTab === "both") && (
                <Select value={chartType} onValueChange={changeChartType}>
                  <SelectTrigger className="h-9 w-[130px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {chartTypeOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} title={opt.hint}>
                        <div className="flex items-center gap-2">
                          <opt.icon className="h-4 w-4" />
                          {opt.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/* Chart image for reports and slide decks */}
              {(activeTab === "chart" || activeTab === "both") && (
                <ExportChartButton
                  chartRef={chartRef}
                  filename={query.name}
                  label="Chart image"
                  variant="outline"
                  disabled={!chartOptions}
                />
              )}

            </div>
          </div>

          <TabsContent value="both" className="mt-4 space-y-4">
            <Card>
              <CardContent className="p-4">{renderChart(260)}</CardContent>
            </Card>
            <Card className="print-break">
              <CardContent className="p-4">{renderGrid(240, 42)}</CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="chart" className="mt-4">
            <Card>
              <CardContent className="p-4">{renderChart(500)}</CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="table" className="mt-4">
            <Card>
              <CardContent className="p-0">{renderGrid()}</CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        <Card>
          <CardContent className="p-0">{renderGrid()}</CardContent>
        </Card>
      )}
    </div>
  );
}
