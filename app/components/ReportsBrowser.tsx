"use client";

// The Reports page: every report the signed-in user may open, as cards under their
// categories, with a search box that narrows them.
//
// The box matches the same way as the search in the header (lib/reportSearch: name,
// description and category, best match first, favourites ahead), but shows the matches
// as cards on the page instead of in a dropdown. `reports` and `categories` come from
// the server already limited to this user (lib/reportCatalogue).
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, FolderOpen, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import EmptyState from "@/app/components/EmptyState";
import ReportCard, { type CardReport } from "@/app/components/ReportCard";
import {
  UNCATEGORIZED,
  categoryHref,
  countReportsByCategory,
  searchReports,
  type ReportCategory,
} from "@/lib/reportSearch";

type Props = {
  reports: CardReport[];
  categories: ReportCategory[];
  favoriteIds?: string[];
};

const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";
const NO_FAVORITES: string[] = [];

export default function ReportsBrowser({ reports, categories, favoriteIds = NO_FAVORITES }: Props) {
  const [query, setQuery] = useState("");
  const typed = query.trim().length > 0;
  const favorites = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  // every match, best first; then favourites ahead of the rest (as the header search does)
  const hits = useMemo(() => {
    if (!typed) return [];
    const found = searchReports(reports, query, reports.length);
    return [...found.filter((report) => favorites.has(report.id)), ...found.filter((report) => !favorites.has(report.id))];
  }, [reports, query, typed, favorites]);

  const sections = useMemo(
    () =>
      countReportsByCategory(reports, categories).map((category) => ({
        ...category,
        reports: reports.filter((report) => (report.category?.value ?? UNCATEGORIZED) === category.value),
      })),
    [reports, categories]
  );

  if (reports.length === 0) {
    return (
      <EmptyState
        icon={<FolderOpen />}
        title="No reports for you yet"
        description="Your account cannot open any reports. If you expected to see some, ask a site administrator to check your roles."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setQuery("");
            }}
            placeholder="Search reports..."
            aria-label="Search your reports"
            className="h-11 pl-9 text-base shadow-card"
            autoFocus
          />
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {typed
            ? `${hits.length} of ${reports.length} reports`
            : `${reports.length} report${reports.length === 1 ? "" : "s"} in ${sections.length} categor${sections.length === 1 ? "y" : "ies"}`}
        </p>
      </div>

      {typed ? (
        hits.length === 0 ? (
          <EmptyState icon={<Search />} title="No reports match" description={`Nothing you can open matches "${query.trim()}".`}>
            <Button variant="outline" size="sm" onClick={() => setQuery("")}>
              <X className="mr-2 h-4 w-4" />
              Clear the search
            </Button>
          </EmptyState>
        ) : (
          <ul className={GRID} aria-label="Matching reports">
            {hits.map((report) => (
              <li key={report.id}>
                <ReportCard report={report} showCategory favorite={favorites.has(report.id)} />
              </li>
            ))}
          </ul>
        )
      ) : (
        sections.map((section) => (
          <section key={section.value} aria-labelledby={`reports-${section.value}`} className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b pb-2">
              <h2 id={`reports-${section.value}`} className="text-lg font-semibold">
                {section.label}
              </h2>
              <span className="text-sm text-muted-foreground">
                {section.count} report{section.count === 1 ? "" : "s"}
              </span>
              <Link
                href={categoryHref(section.value)}
                className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Open category
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <ul className={GRID}>
              {section.reports.map((report) => (
                <li key={report.id}>
                  <ReportCard report={report} favorite={favorites.has(report.id)} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
