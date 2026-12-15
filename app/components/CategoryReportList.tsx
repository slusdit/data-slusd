"use client";

// The reports of one category, with a box to narrow them down.
//
// `reports` comes from the server already limited to what the signed-in user may open
// (lib/reportCatalogue); the filter only narrows that list in the browser.
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import EmptyState from "@/app/components/EmptyState";
import { Input } from "@/components/ui/input";
import ReportCard, { type CardReport } from "@/app/components/ReportCard";
import { searchReports } from "@/lib/reportSearch";

type CategoryReport = CardReport;

/** Below this many reports the whole list is in view, so the filter box is left out. */
const FILTER_FROM = 7;

export default function CategoryReportList({ reports }: { reports: CategoryReport[] }) {
  const [filter, setFilter] = useState("");
  const typed = filter.trim().length > 0;
  const shown = useMemo(
    () => (typed ? searchReports(reports, filter, reports.length) : reports),
    [reports, filter, typed]
  );

  return (
    <div className="space-y-4">
      {reports.length >= FILTER_FROM && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter these reports..."
              aria-label="Filter the reports in this category"
              className="pl-9"
            />
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {typed ? `Showing ${shown.length} of ${reports.length}` : ""}
          </p>
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState icon={<Search />} title="No reports match" description={`Nothing in this category matches "${filter.trim()}".`}>
          <Button variant="outline" size="sm" onClick={() => setFilter("")}>
            <X className="mr-2 h-4 w-4" />
            Clear the filter
          </Button>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((report) => (
            <li key={report.id}>
              <ReportCard report={report} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
