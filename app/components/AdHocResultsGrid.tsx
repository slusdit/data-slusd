"use client";

/**
 * Results grid for ad-hoc queries (AI query builder, custom query builder).
 * The shared ReportDataGrid plus an export bar; fills its parent's height.
 * Column layout is not remembered because every run can return new columns.
 */
import { useCallback, useState } from "react";
import type { GridApi } from "ag-grid-community";
import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import ReportDataGrid, { exportGridCsv, exportGridExcel } from "@/app/components/ReportDataGrid";

interface AdHocResultsGridProps {
  rows: Record<string, unknown>[];
  /** base file name for exports */
  exportName?: string;
}

export default function AdHocResultsGrid({ rows, exportName = "query_results" }: AdHocResultsGridProps) {
  const [api, setApi] = useState<GridApi | null>(null);
  const [selectedCount, setSelectedCount] = useState(0);

  const handleSelectionChanged = useCallback((selected: unknown[]) => setSelectedCount(selected.length), []);

  const runExport = (kind: "CSV" | "Excel") => {
    if (!api) return;
    const onlySelected = selectedCount > 0;
    if (kind === "CSV") exportGridCsv(api, exportName, onlySelected);
    else exportGridExcel(api, exportName, onlySelected);
    toast.success(
      onlySelected ? `Exported ${selectedCount.toLocaleString()} selected rows to ${kind}` : `Exported to ${kind}`
    );
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-end gap-2">
        {selectedCount > 0 && (
          <span className="mr-auto text-sm text-muted-foreground">
            {selectedCount.toLocaleString()} selected - exports include only these rows
          </span>
        )}
        <Button variant="outline" size="sm" onClick={() => runExport("CSV")} disabled={!api}>
          <Download className="mr-2 h-4 w-4" />
          CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => runExport("Excel")} disabled={!api}>
          <FileSpreadsheet className="mr-2 h-4 w-4" />
          Excel
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <ReportDataGrid rows={rows} onGridReady={setApi} onSelectionChanged={handleSelectionChanged} />
      </div>
    </div>
  );
}
