"use client";

// The "find a report" parts of the home page: a search box, the reports this browser
// opened recently, and the categories to browse. Three components, because each is a
// home page section the user can move or hide (lib/homePrefs).
//
// `reports` and `categories` are the signed-in user's own catalogue, already filtered
// by role on the server (lib/reportCatalogue), and `pages` the pages their roles allow
// (lib/navPages). Recently viewed comes from this browser's localStorage and is checked
// against that same catalogue, so a report the user can no longer open is not listed.
import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, FileSpreadsheet, FolderOpen, LayoutGrid } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { searchNavPages, type NavPage } from "@/lib/navPages";
import { REPORT_HISTORY_KEY, getReportHistory, visibleHistory } from "@/lib/reportHistory";
import {
  categoryHref,
  countReportsByCategory,
  reportHref,
  searchReports,
  type ReportCategory,
  type SearchableReport,
} from "@/lib/reportSearch";

const MAX_RESULTS = 8;
const MAX_RECENT = 5;

// The stored history as a string, so React can compare snapshots; "[]" on the server
const subscribeToStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const readHistory = () => {
  try {
    return window.localStorage.getItem(REPORT_HISTORY_KEY) ?? "[]";
  } catch {
    return "[]";
  }
};
const noHistory = () => "[]";

export function HomeSearch({ reports, pages }: { reports: SearchableReport[]; pages: NavPage[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const typed = query.trim().length > 0;
  const reportHits = useMemo(() => searchReports(reports, query, MAX_RESULTS), [reports, query]);
  const pageHits = useMemo(() => searchNavPages(pages, query).slice(0, 4), [pages, query]);

  return (
    <div
      className="relative max-w-2xl"
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setQuery("");
          setOpen(false);
        }
      }}
    >
      {/* matching and ranking are done by lib/reportSearch, not by the list component */}
      <Command shouldFilter={false} label="Search reports and pages" className="overflow-visible rounded-lg border shadow-xs">
        <CommandInput
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            setOpen(true);
          }}
          placeholder={`Search ${reports.length.toLocaleString()} reports...`}
          className="h-12 text-base"
        />
        {typed && open && (
          <CommandList
            // keep focus in the input while a result is clicked
            onMouseDown={(event) => event.preventDefault()}
            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-[420px] rounded-lg border bg-popover shadow-lg"
          >
            <CommandEmpty>No reports or pages match.</CommandEmpty>
            {reportHits.length > 0 && (
              <CommandGroup heading="Reports">
                {reportHits.map((report) => (
                  <CommandItem
                    key={report.id}
                    value={`report-${report.id}`}
                    onSelect={() => router.push(reportHref(report))}
                    className="py-2"
                  >
                    <FileSpreadsheet className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{report.name}</div>
                      {report.description && (
                        <div className="truncate text-xs text-muted-foreground">{report.description}</div>
                      )}
                    </div>
                    {report.category && (
                      <span className="ml-2 shrink-0 text-xs text-muted-foreground">{report.category.label}</span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {pageHits.length > 0 && (
              <CommandGroup heading="Pages">
                {pageHits.map((page) => (
                  <CommandItem key={page.key} value={`page-${page.key}`} onSelect={() => router.push(page.href)} className="py-2">
                    <LayoutGrid className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{page.title}</div>
                      <div className="truncate text-xs text-muted-foreground">{page.description}</div>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        )}
      </Command>
    </div>
  );
}

/**
 * The last reports opened in this browser, limited to ones still in the user's
 * catalogue. `emptyHint` is shown instead of nothing when there are none yet.
 */
export function HomeRecent({ reports, emptyHint }: { reports: SearchableReport[]; emptyHint?: string }) {
  const storedHistory = useSyncExternalStore(subscribeToStorage, readHistory, noHistory);
  const recent = useMemo(
    () => visibleHistory(getReportHistory({ getItem: () => storedHistory, setItem: () => {} }), reports, MAX_RECENT),
    [storedHistory, reports]
  );
  if (recent.length === 0 && !emptyHint) return null;

  return (
    <section aria-labelledby="home-recent" className="space-y-3">
      <div className="flex items-center gap-2">
        <Clock className="h-5 w-5 text-muted-foreground" />
        <h2 id="home-recent" className="text-lg font-semibold">
          Recently viewed
        </h2>
      </div>
      {recent.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyHint}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {recent.map((report) => (
            <li key={report.id}>
              <Link
                href={reportHref(report)}
                title={report.description || report.name}
                className="flex max-w-[20rem] items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{report.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function HomeCategories({ reports, categories }: { reports: SearchableReport[]; categories: ReportCategory[] }) {
  const categoryCards = useMemo(() => countReportsByCategory(reports, categories), [reports, categories]);
  if (categoryCards.length === 0) return null;

  return (
    <section aria-labelledby="home-categories" className="space-y-3">
      <div className="flex items-center gap-2">
        <FolderOpen className="h-5 w-5 text-muted-foreground" />
        <h2 id="home-categories" className="text-lg font-semibold">
          Browse by category
        </h2>
      </div>
      <ul className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {categoryCards.map((category) => (
          <li key={category.value}>
            <Link
              href={categoryHref(category.value)}
              className="group flex h-full items-center justify-between gap-3 rounded-lg border bg-card p-4 transition-shadow hover:shadow-md"
            >
              <div className="min-w-0">
                <div className="truncate font-medium group-hover:text-primary">{category.label}</div>
                <div className="text-xs text-muted-foreground">
                  {category.count} report{category.count === 1 ? "" : "s"}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
