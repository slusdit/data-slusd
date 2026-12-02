"use client";

// The reports of one category, with a box to narrow them down.
//
// `reports` comes from the server already limited to what the signed-in user may open
// (lib/reportCatalogue); the filter only narrows that list in the browser.
import { useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, Search, Table2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { reportHref, searchReports, type SearchableReport } from "@/lib/reportSearch";

type CategoryReport = SearchableReport & { chart?: boolean };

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
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center text-muted-foreground">
            <p>No reports in this category match &ldquo;{filter.trim()}&rdquo;.</p>
            <Button variant="outline" size="sm" onClick={() => setFilter("")}>
              <X className="mr-2 h-4 w-4" />
              Clear the filter
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((report) => {
            const Icon = report.chart ? BarChart3 : Table2;
            return (
              <li key={report.id}>
                <Link href={reportHref(report)} className="group block h-full">
                  <Card className="h-full transition-colors group-hover:border-primary">
                    <CardHeader>
                      <CardTitle className="flex items-start gap-2 text-base">
                        <span title={report.chart ? "Chart and table" : "Table"} className="mt-0.5 shrink-0">
                          <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <span className="sr-only">{report.chart ? "Chart and table: " : "Table: "}</span>
                        </span>
                        <span className="group-hover:text-primary">{report.name}</span>
                      </CardTitle>
                      {report.description && (
                        <CardDescription className="line-clamp-3">{report.description}</CardDescription>
                      )}
                    </CardHeader>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
