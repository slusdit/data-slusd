"use client";

/**
 * Read-only view of the admin audit log (finding U8), super admins only.
 * An AG Grid with search, column filters and CSV export; each row expands
 * (master/detail) to show the before and after snapshots.
 */
import "@/app/components/providers/agGridSetup";
import { ADMIN_GRID_HEIGHT, ADMIN_STATUS_BAR } from "@/app/components/adminGrid";
import FillHeight from "@/app/components/FillHeight";
import { useCallback, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { AgGridReact, type CustomCellRendererProps } from "ag-grid-react";
import type { ColDef } from "ag-grid-community";
import { Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { adminGridTheme } from "@/lib/agGridTheme";
import GridSearchInput from "./GridSearchInput";

/** Fits two 16rem snapshot panes plus their labels and padding. */
const DETAIL_ROW_HEIGHT = 320;

export interface AuditEntry {
  id: string;
  createdAt: string | Date;
  actorId: string;
  actorEmail: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
}

function Snapshot({ label, value }: { label: string; value: unknown }) {
  if (value === null || value === undefined) return null;
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted-foreground mb-1">{label}</p>
      <pre className="max-h-64 overflow-auto rounded-sm bg-muted p-2 text-xs whitespace-pre-wrap break-words">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

/** Name of the thing that changed, from the after/before snapshot. */
function entityName(entry: AuditEntry): string {
  return (
    (entry.after as { name?: string } | null)?.name ??
    (entry.before as { name?: string } | null)?.name ??
    entry.entityId ??
    ""
  );
}

function hasSnapshot(entry: AuditEntry | undefined): boolean {
  if (!entry) return false;
  return (entry.before !== null && entry.before !== undefined) || (entry.after !== null && entry.after !== undefined);
}

/** Master/detail row: the before and after snapshots side by side. */
function AuditDetail({ data }: CustomCellRendererProps<AuditEntry>) {
  if (!data) return null;
  return (
    <div className="h-full overflow-auto bg-muted/30 p-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Snapshot label="Before" value={data.before} />
        <Snapshot label="After" value={data.after} />
      </div>
    </div>
  );
}

const defaultColDef: ColDef<AuditEntry> = {
  sortable: true,
  resizable: true,
  floatingFilter: true,
};

const columnDefs: ColDef<AuditEntry>[] = [
  {
    headerName: "When",
    colId: "createdAt",
    // expand/collapse chevron for the snapshots
    cellRenderer: "agGroupCellRenderer",
    valueGetter: (p) => (p.data ? new Date(p.data.createdAt) : null),
    valueFormatter: (p) => (p.value ? (p.value as Date).toLocaleString() : ""),
    getQuickFilterText: (p) => (p.value ? (p.value as Date).toLocaleString() : ""),
    filter: "agDateColumnFilter",
    sort: "desc",
    minWidth: 220,
    flex: 1,
  },
  {
    headerName: "Who",
    colId: "actor",
    valueGetter: (p) => p.data?.actorEmail ?? p.data?.actorId ?? "",
    filter: "agTextColumnFilter",
    minWidth: 200,
    flex: 1.2,
  },
  // few distinct values: the (Enterprise) set filter is a tick list
  { headerName: "Action", field: "action", filter: "agSetColumnFilter", width: 140 },
  { headerName: "Entity", field: "entity", filter: "agSetColumnFilter", width: 150 },
  {
    headerName: "Name",
    colId: "name",
    valueGetter: (p) => (p.data ? entityName(p.data) : ""),
    filter: "agTextColumnFilter",
    minWidth: 200,
    flex: 1.5,
  },
];

export default function AuditLogPanel({ entries }: { entries: AuditEntry[] }) {
  const { resolvedTheme } = useTheme();
  const gridRef = useRef<AgGridReact<AuditEntry>>(null);
  const [quickFilter, setQuickFilter] = useState("");

  const exportCsv = useCallback(() => {
    gridRef.current?.api?.exportDataAsCsv({
      fileName: `audit_log_${new Date().toISOString().split("T")[0]}.csv`,
    });
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Audit Log</CardTitle>
        <CardDescription>
          The most recent {entries.length} changes to reports, categories, users and AI fragments made
          through the admin tools. Emulation has its own log.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <GridSearchInput value={quickFilter} onChange={setQuickFilter} placeholder="Search the audit log..." />
              <Button variant="outline" onClick={exportCsv}>
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            </div>
            <FillHeight fallback={ADMIN_GRID_HEIGHT} gap={52} className="w-full">
            <AgGridReact<AuditEntry>
              ref={gridRef}
              theme={adminGridTheme(resolvedTheme)}
              rowData={entries}
              columnDefs={columnDefs}
              defaultColDef={defaultColDef}
              getRowId={(params) => params.data.id}
              quickFilterText={quickFilter}
              masterDetail
              isRowMaster={hasSnapshot}
              detailCellRenderer={AuditDetail}
              detailRowHeight={DETAIL_ROW_HEIGHT}
              statusBar={ADMIN_STATUS_BAR}
              enableCellTextSelection
              animateRows
            />
            </FillHeight>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
