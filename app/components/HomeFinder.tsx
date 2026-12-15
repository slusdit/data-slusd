"use client";

// The "find a report" parts of the home page: the reports this browser opened recently
// and the categories to browse. Two components, because each is a home page section the
// user can move or hide (lib/homePrefs). Searching is the header's job (CommandPalette).
//
// `reports` and `categories` are the signed-in user's own catalogue, already filtered
// by role on the server (lib/reportCatalogue). Recently viewed comes from this browser's localStorage and is checked
// against that same catalogue, so a report the user can no longer open is not listed.
import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Clock, FileSpreadsheet, FolderOpen } from "lucide-react";
import { REPORT_HISTORY_KEY, getReportHistory, visibleHistory } from "@/lib/reportHistory";
import {
  categoryHref,
  countReportsByCategory,
  reportHref,
  type ReportCategory,
  type SearchableReport,
} from "@/lib/reportSearch";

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
                className="flex max-w-[20rem] items-center gap-2 rounded-lg border border-border/70 bg-card px-3 py-2 text-sm shadow-card transition-colors hover:border-primary hover:text-primary"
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
              className="group flex h-full items-center justify-between gap-3 rounded-xl border border-border/70 bg-card p-4 shadow-card transition-colors hover:border-primary"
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
