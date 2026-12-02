"use client";

// Search box in the header and the Ctrl+K palette it opens: jump to a report or page.
//
// `reports` is the signed-in user's own catalogue, already filtered by role on the
// server (lib/reportCatalogue), and `pages` the pages their roles allow (lib/navPages).
// Nothing else is searched, so nothing the user cannot open can appear here.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, FolderClosed, LayoutGrid, Search, Star } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { searchNavPages, type NavPage } from "@/lib/navPages";
import {
  categoryHref,
  countReportsByCategory,
  reportHref,
  searchReports,
  type ReportCategory,
  type SearchableReport,
} from "@/lib/reportSearch";

type Props = {
  reports: SearchableReport[];
  pages: NavPage[];
  /** ids of the user's favourite reports, offered before anything is typed */
  favoriteIds?: string[];
  /** the catalogue's categories, in menu order; listed for browsing before anything is typed */
  categories?: ReportCategory[];
};

/** How many reports to list for one search. */
const MAX_RESULTS = 12;

const NO_CATEGORIES: ReportCategory[] = [];

export default function CommandPalette({ reports, pages, favoriteIds = [], categories = NO_CATEGORIES }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const onOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  }, []);

  const go = useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href);
    },
    [router, onOpenChange]
  );

  const typed = query.trim().length > 0;
  const favorites = useMemo(() => {
    const ids = new Set(favoriteIds);
    return reports.filter((report) => ids.has(report.id));
  }, [reports, favoriteIds]);
  const reportHits = useMemo(() => searchReports(reports, query, MAX_RESULTS), [reports, query]);
  const pageHits = useMemo(() => searchNavPages(pages, query), [pages, query]);
  const shownReports = typed ? reportHits : favorites;
  const categoryList = useMemo(() => countReportsByCategory(reports, categories), [reports, categories]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search reports and pages"
        // mainTitle-foreground is the header's light ink in every theme (title-foreground is dark in light mode)
        className="flex h-9 items-center gap-2 rounded-md border border-mainTitle-foreground/40 bg-mainTitle-foreground/15 px-3 text-sm font-normal text-mainTitle-foreground transition-colors hover:bg-mainTitle-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mainTitle-foreground md:w-56 lg:w-72"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden flex-1 text-left md:inline">Search reports...</span>
        <kbd className="hidden rounded border border-mainTitle-foreground/40 px-1.5 text-xs lg:inline">Ctrl K</kbd>
      </button>

      <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false}>
        <DialogTitle className="sr-only">Search reports and pages</DialogTitle>
        <DialogDescription className="sr-only">
          Type to search the reports and pages you have access to, then press Enter to open one.
        </DialogDescription>
        {/* matching and ranking are done by lib/reportSearch, not by the list component */}
        <CommandInput value={query} onValueChange={setQuery} placeholder="Search reports and pages..." />
        <CommandList>
          <CommandEmpty>No reports or pages match.</CommandEmpty>
          {shownReports.length > 0 && (
            <CommandGroup heading={typed ? "Reports" : "Favourite reports"}>
              {shownReports.map((report) => (
                <CommandItem key={report.id} value={`report-${report.id}`} onSelect={() => go(reportHref(report))}>
                  {typed ? (
                    <FileSpreadsheet className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <Star className="mr-2 h-4 w-4 shrink-0 text-yellow-500" />
                  )}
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
          {!typed && categoryList.length > 0 && (
            <CommandGroup heading="Browse by category">
              {categoryList.map((category) => (
                <CommandItem
                  key={category.value}
                  value={`category-${category.value}`}
                  onSelect={() => go(categoryHref(category.value))}
                >
                  <FolderClosed className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{category.label}</span>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                    {category.count} {category.count === 1 ? "report" : "reports"}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {pageHits.length > 0 && (
            <CommandGroup heading="Pages">
              {pageHits.map((page) => (
                <CommandItem key={page.key} value={`page-${page.key}`} onSelect={() => go(page.href)}>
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
      </CommandDialog>
    </>
  );
}
