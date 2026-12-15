"use client";
// Registers AG Grid Enterprise modules + licence for this grid (finding P1)
import "@/app/components/providers/agGridSetup";
import { ADMIN_GRID_HEIGHT, ADMIN_STATUS_BAR } from "@/app/components/adminGrid";
import FillHeight from "@/app/components/FillHeight";

// Admin Reports tab: every saved report, which category it is in and who can open it.
//
// The category is changed right in the grid (click the cell, or select rows and use
// "Move to category"); everything else is in the edit dialog. "Who can open it" is
// worked out by lib/reportAccess from the same rule the app enforces, using the
// category's current roles, so it follows changes made on the Categories tab.
import { useRef, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AgGridReact, type CustomCellRendererProps } from "ag-grid-react";
import type { CellEditRequestEvent, ColDef } from "ag-grid-community";
import { multiRowSelection, selectionColumnDef } from "@/lib/agGridSelection";
import { adminGridTheme } from "@/lib/agGridTheme";
import GridSearchInput from "./GridSearchInput";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { deleteQuery } from "@/lib/deleteQuery";
import { deleteQueries } from "@/lib/actions/adminBulk";
import { setReportsCategory, setReportsDistrictWide } from "@/lib/actions/adminAccess";
import { describeReportAccess, reportAccessText, type ReportAccess } from "@/lib/reportAccess";
import { REPORT_SCOPE_TEXT, reportScopeKind } from "@/lib/dataScope";
import { useTheme } from "next-themes";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  Pencil,
  Trash2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  ChevronDown,
  FolderInput,
  Rows3,
  TriangleAlert,
  Globe,
} from "lucide-react";
import Link from "next/link";
import { QueryWithCategory } from "./QueryBar";
import AddQueryForm from "./forms/AddQueryForm";
import FormDialog from "./forms/FormDialog";
import EditQueryDialog from "./forms/EditQueryDialog";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import type { EditQueryFormValues } from "@/lib/querySchemas";

type AdminCategory = { id: string; label: string; value: string; roles?: { role: string }[] };

/** A report row as the admin page loads it (its own roles included). */
type AdminQuery = QueryWithCategory & { roles?: { role: string }[]; districtWide?: boolean | null };

type QueryAdminGridProps = {
  dataIn: QueryWithCategory[];
  categories: AdminCategory[];
  session: any;
};

type GridContext = {
  categoriesById: Map<string, AdminCategory>;
  onEdit: (query: AdminQuery) => void;
  onDuplicate: (query: AdminQuery) => void;
  onDelete: (query: AdminQuery) => void;
};

/** What the Category column shows, and groups under, for a report in no category. */
const NO_CATEGORY = "No category";

const categoryOf = (query: AdminQuery, context: GridContext) =>
  query.categoryId ? context.categoriesById.get(query.categoryId) : undefined;

const accessOf = (query: AdminQuery, context: GridContext): ReportAccess =>
  describeReportAccess({
    publicQuery: query.publicQuery,
    roles: query.roles,
    // the category's roles as they are now, not as they were when the report was loaded
    category: categoryOf(query, context) ?? null,
  });

const EVERYONE_BADGE =
  "inline-flex items-center gap-1 rounded-full border border-current/50/60 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200";

function NameCell({ data, value, context }: CustomCellRendererProps<AdminQuery, string, GridContext>) {
  if (!data) return null;
  return (
    <Link
      href={`/query/${categoryOf(data, context)?.value?.toLowerCase() || "general"}/${data.id}`}
      target="_blank"
      className="text-primary hover:underline flex items-center gap-1"
    >
      {value}
      <ExternalLink className="h-3 w-3" />
    </Link>
  );
}

function CategoryCell({ data, value }: CustomCellRendererProps<AdminQuery, string, GridContext>) {
  // group rows have no report behind them
  if (!data) return <>{value}</>;
  return (
    <div className="flex h-full cursor-pointer items-center justify-between gap-1" title="Click to move this report to another category">
      <span className={`truncate ${value === NO_CATEGORY ? "text-muted-foreground" : ""}`}>{value}</span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
    </div>
  );
}

function AccessCell({ data, context }: CustomCellRendererProps<AdminQuery, string, GridContext>) {
  if (!data) return null;
  const access = accessOf(data, context);
  if (access.kind === "everyone") {
    return (
      <div className="flex h-full items-center">
        <span className={EVERYONE_BADGE}>
          <TriangleAlert className="h-3 w-3" aria-hidden="true" />
          {access.reason === "public" ? "Everyone (public)" : "Everyone (no roles)"}
        </span>
      </div>
    );
  }
  return (
    <div className="flex h-full items-center gap-1 overflow-hidden">
      {access.roles.map((role) => (
        <Badge key={role} variant="secondary" className="text-xs shrink-0">
          {role}
        </Badge>
      ))}
    </div>
  );
}

function ActionsCell({ data, context }: CustomCellRendererProps<AdminQuery, unknown, GridContext>) {
  if (!data) return null;
  return (
    <div className="flex gap-1 items-center h-full">
      <Button variant="ghost" size="sm" onClick={() => context.onEdit(data)} className="h-7 w-7 p-0" aria-label={`Edit ${data.name}`} title="Edit">
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => context.onDuplicate(data)}
        className="h-7 w-7 p-0"
        aria-label={`Duplicate ${data.name}`}
        title="Duplicate"
      >
        <Copy className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => context.onDelete(data)}
        className="h-7 w-7 p-0 text-destructive hover:text-destructive/80"
        aria-label={`Delete ${data.name}`}
        title="Delete"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

const DEFAULT_COL_DEF: ColDef<AdminQuery> = { resizable: true, sortable: true };

export default function QueryAdminGrid({ dataIn, categories, session }: QueryAdminGridProps) {
  const gridRef = useRef<AgGridReact<AdminQuery>>(null);
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const [queries, setQueries] = useState<AdminQuery[]>(dataIn);
  const [dialog, setDialog] = useState<{ mode: "edit" | "duplicate"; query: QueryWithCategory } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedRows, setSelectedRows] = useState<AdminQuery[]>([]);
  const [quickFilter, setQuickFilter] = useState("");
  const [queryToDelete, setQueryToDelete] = useState<AdminQuery | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [grouped, setGrouped] = useState(false);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [onlyUnlimited, setOnlyUnlimited] = useState(false);

  const myTheme = adminGridTheme(resolvedTheme);

  const categoriesById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);

  // Handlers reach the cell renderers through the grid context, so the column
  // definitions stay the same object from one render to the next.
  const gridContext: GridContext = useMemo(
    () => ({
      categoriesById,
      onEdit: (query) => setDialog({ mode: "edit", query }),
      onDuplicate: (query) => setDialog({ mode: "duplicate", query }),
      onDelete: (query) => setQueryToDelete(query),
    }),
    [categoriesById]
  );

  const categoryLabels = useMemo(() => categories.map((category) => category.label), [categories]);

  const columnDefs = useMemo<ColDef<AdminQuery>[]>(
    () => [
      {
        headerName: "Name",
        field: "name",
        flex: 1,
        minWidth: 200,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        cellRenderer: NameCell,
      },
      {
        headerName: "Category",
        colId: "category",
        width: 190,
        filter: true,
        floatingFilter: true,
        valueGetter: (params) => (params.data ? categoryOf(params.data, params.context)?.label ?? NO_CATEGORY : undefined),
        cellRenderer: CategoryCell,
        // changed in place; the edit is sent to the server by onCellEditRequest
        editable: (params) => Boolean(params.data),
        singleClickEdit: true,
        cellEditor: "agSelectCellEditor",
        cellEditorParams: { values: [NO_CATEGORY, ...categoryLabels] },
      },
      {
        headerName: "Who can open it",
        colId: "access",
        flex: 1,
        minWidth: 220,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        valueGetter: (params) => (params.data ? reportAccessText(accessOf(params.data, params.context)) : undefined),
        tooltipValueGetter: (params) =>
          params.data ? `${reportAccessText(accessOf(params.data, params.context))}. Admins can always open it.` : undefined,
        cellRenderer: AccessCell,
      },
      {
        // What the report's SQL is limited by. "Not limited" runs for admins only.
        headerName: "Limited by",
        colId: "scope",
        width: 230,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        valueGetter: (params) => (params.data ? REPORT_SCOPE_TEXT[reportScopeKind(params.data)] : undefined),
        tooltipValueGetter: (params) =>
          params.data && reportScopeKind(params.data) === "none"
            ? "The SQL has no @@asc, @@mystudents(...), @@myclasses(...) or @@tn, so only admins can run it. Add one, or mark the report district-wide if it is meant to be the same for everyone."
            : undefined,
        cellClass: (params) => (params.data && reportScopeKind(params.data) === "none" ? "text-amber-700 dark:text-amber-300 font-medium" : ""),
      },
      {
        headerName: "Description",
        field: "description",
        flex: 1,
        minWidth: 200,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        tooltipField: "description",
      },
      {
        headerName: "Chart",
        colId: "chart",
        width: 120,
        filter: true,
        floatingFilter: true,
        valueGetter: (params) => (params.data ? (params.data.chart ? (params.data.chartTypeKey || "bar").toLowerCase() : "none") : undefined),
        cellClass: (params) => (params.value === "none" ? "text-muted-foreground" : ""),
      },
      {
        // Hidden: the SQL is in the edit dialog. It still counts for the search box.
        headerName: "SQL Query",
        field: "query",
        hide: true,
        filter: "agTextColumnFilter",
      },
      {
        headerName: "Actions",
        colId: "actions",
        width: 120,
        pinned: "right",
        sortable: false,
        filter: false,
        resizable: false,
        cellRenderer: ActionsCell,
      },
    ],
    [categoryLabels]
  );

  /** Move reports to a category (null = none): one audited server call, then the rows here. */
  const moveReports = useCallback(
    async (ids: string[], category: AdminCategory | null) => {
      if (ids.length === 0) return;
      setIsLoading(true);
      try {
        const result = await setReportsCategory(ids, category?.id ?? null);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        const moved = new Set(ids);
        setQueries((prev) =>
          prev.map((q) => (moved.has(q.id) ? { ...q, categoryId: category?.id ?? null, category: (category ?? null) as AdminQuery["category"] } : q))
        );
        const where = category ? `to ${category.label}` : "out of every category";
        toast.success(
          result.updated === 0
            ? "Already there, nothing to move"
            : `Moved ${result.updated} ${result.updated === 1 ? "report" : "reports"} ${where}`
        );
        // the Categories tab counts reports per category
        router.refresh();
      } catch {
        toast.error("The category could not be changed. Try again.");
      } finally {
        setIsLoading(false);
      }
    },
    [router]
  );

  // The grid is in read-only edit mode: it asks, the server decides, the state above answers.
  const onCellEditRequest = useCallback(
    (event: CellEditRequestEvent<AdminQuery>) => {
      if (event.column.getColId() !== "category" || !event.data) return;
      if (event.newValue === event.oldValue) return;
      const category = event.newValue === NO_CATEGORY ? null : categories.find((c) => c.label === event.newValue);
      if (category === undefined) return;
      void moveReports([event.data.id], category);
    },
    [categories, moveReports]
  );

  const toggleGrouped = () => {
    const next = !grouped;
    setGrouped(next);
    gridRef.current?.api?.applyColumnState({ state: [{ colId: "category", rowGroup: next, hide: next }] });
  };

  const toggleOnlyOpen = () => {
    const next = !onlyOpen;
    setOnlyOpen(next);
    const api = gridRef.current?.api;
    if (!api) return;
    void api
      .setColumnFilterModel("access", next ? { filterType: "text", type: "startsWith", filter: "Everyone" } : null)
      .then(() => api.onFilterChanged());
  };

  const toggleOnlyUnlimited = () => {
    const next = !onlyUnlimited;
    setOnlyUnlimited(next);
    const api = gridRef.current?.api;
    if (!api) return;
    void api
      .setColumnFilterModel("scope", next ? { filterType: "text", type: "startsWith", filter: "Not limited" } : null)
      .then(() => api.onFilterChanged());
  };

  const notLimited = useMemo(() => queries.filter((query) => reportScopeKind(query) === "none").length, [queries]);

  /** Mark or unmark the selected reports as district-wide: one audited call, then the rows here. */
  const markDistrictWide = async (ids: string[], districtWide: boolean) => {
    if (ids.length === 0) return;
    setIsLoading(true);
    try {
      const result = await setReportsDistrictWide(ids, districtWide);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const changed = new Set(ids);
      setQueries((prev) => prev.map((query) => (changed.has(query.id) ? { ...query, districtWide } : query)));
      toast.success(
        result.updated === 0
          ? "Nothing to change"
          : districtWide
            ? `${result.updated} ${result.updated === 1 ? "report" : "reports"} marked district-wide`
            : `District-wide mark removed from ${result.updated} ${result.updated === 1 ? "report" : "reports"}`
      );
      router.refresh();
    } catch {
      toast.error("The reports could not be changed. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const openToEveryone = useMemo(
    () => queries.filter((query) => accessOf(query, gridContext).kind === "everyone").length,
    [queries, gridContext]
  );

  // Apply a saved edit to the local grid state (no refetch needed)
  const handleSaved = (id: string, values: EditQueryFormValues) => {
    setQueries((prev) =>
      prev.map((q) => {
        if (q.id !== id) return q;
        const category = categories.find((c) => c.id === values.categoryId);
        return {
          ...q,
          ...values,
          categoryId: values.categoryId || null,
          category: (category || q.category) as AdminQuery["category"],
        };
      })
    );
  };

  const confirmDelete = async () => {
    if (!queryToDelete) return;

    try {
      const ok = await deleteQuery(queryToDelete.id);
      if (!ok) throw new Error("The server refused to delete this report");
      setQueries((prev) => prev.filter((q) => q.id !== queryToDelete.id));
      toast.success("Report deleted");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to delete report: ${errorMessage}`);
      console.error(error);
    } finally {
      setQueryToDelete(null);
    }
  };

  const handleExportCsv = useCallback(() => {
    if (gridRef.current?.api) {
      gridRef.current.api.exportDataAsCsv({
        fileName: `reports_export_${new Date().toISOString().split("T")[0]}.csv`,
        // the SQL too, though its column is hidden; not the buttons
        allColumns: true,
        columnKeys: ["name", "category", "access", "description", "chart", "query"],
      });
      toast.success("Exported CSV");
    }
  }, []);

  const onSelectionChanged = useCallback(() => {
    if (gridRef.current?.api) {
      const selected = gridRef.current.api.getSelectedRows();
      setSelectedRows(selected);
    }
  }, []);

  // Bulk delete: one server action for all selected ids (finding U8)
  const confirmBulkDelete = async () => {
    if (selectedRows.length === 0) return;
    setIsLoading(true);
    try {
      const ids = selectedRows.map((q) => q.id);
      const { deleted } = await deleteQueries(ids);
      setQueries((prev) => prev.filter((q) => !ids.includes(q.id)));
      toast.success(`Deleted ${deleted} ${deleted === 1 ? "report" : "reports"}`);
      gridRef.current?.api?.deselectAll();
      setBulkDeleteOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete reports");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Reports ({queries.length})</h2>
          {selectedRows.length > 0 && (
            <span className="text-sm text-muted-foreground bg-muted px-2 py-1 rounded-sm">
              {selectedRows.length} selected
            </span>
          )}
          {openToEveryone > 0 && (
            <button
              type="button"
              onClick={toggleOnlyOpen}
              aria-pressed={onlyOpen}
              title={onlyOpen ? "Show all reports" : "Show only the reports every signed-in user can open"}
              className={`${EVERYONE_BADGE} cursor-pointer hover:brightness-95 ${onlyOpen ? "ring-2 ring-amber-500" : ""}`}
            >
              <TriangleAlert className="h-3 w-3" aria-hidden="true" />
              {openToEveryone} open to everyone
            </button>
          )}
          {notLimited > 0 && (
            <button
              type="button"
              onClick={toggleOnlyUnlimited}
              aria-pressed={onlyUnlimited}
              title={onlyUnlimited ? "Show all reports" : "Show only the reports that are not limited by school or student, which only admins can run"}
              className={`${EVERYONE_BADGE} cursor-pointer hover:brightness-95 ${onlyUnlimited ? "ring-2 ring-amber-500" : ""}`}
            >
              <TriangleAlert className="h-3 w-3" aria-hidden="true" />
              {notLimited} not limited
            </button>
          )}
        </div>
        <GridSearchInput value={quickFilter} onChange={setQuickFilter} placeholder="Search reports..." />
        <div className="flex flex-wrap gap-2">
          {selectedRows.length > 0 && (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" disabled={isLoading}>
                    <FolderInput className="h-4 w-4 mr-2" />
                    Move to category
                    <ChevronDown className="h-3.5 w-3.5 ml-1.5 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
                  <DropdownMenuLabel>
                    Move {selectedRows.length} {selectedRows.length === 1 ? "report" : "reports"} to
                  </DropdownMenuLabel>
                  {categories.map((category) => (
                    <DropdownMenuItem key={category.id} onClick={() => moveReports(selectedRows.map((q) => q.id), category)}>
                      {category.label}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => moveReports(selectedRows.map((q) => q.id), null)}>{NO_CATEGORY}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" disabled={isLoading}>
                    <Globe className="h-4 w-4 mr-2" />
                    District-wide
                    <ChevronDown className="h-3.5 w-3.5 ml-1.5 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="max-w-xs">
                  <DropdownMenuLabel className="font-normal text-xs text-muted-foreground">
                    A district-wide report shows the same rows to everyone who can open it. Use it only for reports
                    with no student-level data, or ones meant for district staff.
                  </DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => markDistrictWide(selectedRows.map((q) => q.id), true)}>
                    Mark as district-wide
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => markDistrictWide(selectedRows.map((q) => q.id), false)}>
                    Remove the mark
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setBulkDeleteOpen(true)}
                disabled={isLoading}
              >
                {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Selected
              </Button>
              <div className="w-px h-6 bg-border mx-1 self-center" />
            </>
          )}
          <Button variant={grouped ? "secondary" : "outline"} size="sm" aria-pressed={grouped} onClick={toggleGrouped}>
            <Rows3 className="h-4 w-4 mr-2" />
            Group by category
          </Button>
          <FormDialog triggerMessage="Add Report" icon={<Plus className="h-4 w-4" />}>
            <AddQueryForm session={session} categories={categories} />
          </FormDialog>
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      <FillHeight fallback={ADMIN_GRID_HEIGHT} gap={28} className="w-full">
        <AgGridReact<AdminQuery>
          ref={gridRef}
          rowData={queries}
          columnDefs={columnDefs}
          defaultColDef={DEFAULT_COL_DEF}
          context={gridContext}
          theme={myTheme}
          quickFilterText={quickFilter}
          includeHiddenColumnsInQuickFilter={true}
          animateRows={true}
          rowSelection={multiRowSelection("filtered")}
          selectionColumnDef={selectionColumnDef}
          onSelectionChanged={onSelectionChanged}
          readOnlyEdit={true}
          onCellEditRequest={onCellEditRequest}
          autoGroupColumnDef={{ headerName: "Category", minWidth: 260 }}
          groupDefaultExpanded={0}
          getRowId={(params) => params.data.id}
          statusBar={ADMIN_STATUS_BAR}
        />
      </FillHeight>

      {/* Edit / Duplicate (react-hook-form + zod, finding U12) */}
      <EditQueryDialog
        open={!!dialog}
        onOpenChange={(open) => !open && setDialog(null)}
        mode={dialog?.mode ?? "edit"}
        query={dialog?.query ?? null}
        categories={categories}
        createdBy={session?.user?.email ?? ""}
        onSaved={handleSaved}
      />

      {/* Single delete */}
      <AlertDialog open={!!queryToDelete} onOpenChange={(open) => !open && setQueryToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Report</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>&quot;{queryToDelete?.name}&quot;</strong>?
              <br />
              This action cannot be undone and will permanently delete this report from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk delete with typed confirmation (finding U8) */}
      <ConfirmDeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedRows.length} ${selectedRows.length === 1 ? "report" : "reports"}`}
        description="This permanently deletes the selected reports. Users who favourited them will lose those favourites."
        confirmText={String(selectedRows.length)}
        actionLabel="Delete Selected"
        pending={isLoading}
        onConfirm={confirmBulkDelete}
      />
    </div>
  );
}
