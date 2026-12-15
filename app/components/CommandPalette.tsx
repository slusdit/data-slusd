"use client";

// The search box in the header: type in it and the matches drop down underneath.
// Ctrl+K (or Cmd+K) puts the cursor in it from anywhere.
//
// `reports` is the signed-in user's own catalogue, already filtered by role on the
// server (lib/reportCatalogue), and `pages` the pages their roles allow (lib/navPages).
// Nothing else is searched, so nothing the user cannot open can appear here.
//
// Favourites come first: before anything is typed they are the list, and among the
// matches for a search the user's favourites are moved to the top.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command as CommandPrimitive } from "cmdk";
import { FileSpreadsheet, FolderClosed, LayoutGrid, Search, Star } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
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
  /** ids of the user's favourite reports: listed before anything is typed, and first among matches */
  favoriteIds?: string[];
  /** the catalogue's categories, in menu order; listed for browsing before anything is typed */
  categories?: ReportCategory[];
};

/** How many reports to list for one search. */
const MAX_RESULTS = 12;
const NO_CATEGORIES: ReportCategory[] = [];
const NO_FAVORITES: string[] = [];

export default function CommandPalette({ reports, pages, favoriteIds = NO_FAVORITES, categories = NO_CATEGORIES }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        // the search box scrolls away with the top of the header; bring it back
        window.scrollTo({ top: 0 });
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
  }, []);

  const go = useCallback(
    (href: string) => {
      close();
      router.push(href);
    },
    [router, close]
  );

  const typed = query.trim().length > 0;
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const favorites = useMemo(() => reports.filter((report) => favoriteSet.has(report.id)), [reports, favoriteSet]);
  const reportHits = useMemo(() => {
    // every match, best first; then favourites ahead of the rest, each group keeping its order
    const hits = searchReports(reports, query, reports.length);
    return [...hits.filter((r) => favoriteSet.has(r.id)), ...hits.filter((r) => !favoriteSet.has(r.id))].slice(0, MAX_RESULTS);
  }, [reports, query, favoriteSet]);
  const pageHits = useMemo(() => searchNavPages(pages, query), [pages, query]);
  const categoryList = useMemo(() => countReportsByCategory(reports, categories), [reports, categories]);
  const shownReports = typed ? reportHits : favorites;

  return (
    <div
      className="relative"
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      {/* matching and ranking are done by lib/reportSearch, not by the list component */}
      <Command shouldFilter={false} label="Search reports and pages" className="overflow-visible bg-transparent text-sm font-normal">
        {/* title-foreground is the ink on the header bar in every theme */}
        <div className="flex h-9 w-9 items-center rounded-md border border-title-foreground/40 bg-title-foreground/15 px-2.5 text-title-foreground transition-[width,background-color] focus-within:w-40 focus-within:bg-title-foreground/25 focus-within:ring-2 focus-within:ring-title-foreground/70 hover:bg-title-foreground/25 md:w-56 md:focus-within:w-56 lg:w-80 lg:focus-within:w-80">
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <CommandPrimitive.Input
            ref={inputRef}
            value={query}
            onValueChange={(value) => {
              setQuery(value);
              setOpen(true);
            }}
            placeholder="Search reports..."
            className="ml-2 h-full w-full min-w-0 bg-transparent text-sm font-normal text-title-foreground outline-hidden placeholder:text-title-foreground/75"
          />
          {!open && (
            <kbd className="ml-2 hidden shrink-0 rounded border border-title-foreground/40 px-1.5 text-xs lg:inline" aria-hidden="true">
              Ctrl K
            </kbd>
          )}
        </div>
        {open && (
          <CommandList
            // keep focus in the input while a result is clicked. The box sits right of centre
            // in the header, so on phone-width screens the list spans the screen instead of
            // hanging off the box.
            onMouseDown={(event) => event.preventDefault()}
            className="absolute left-0 top-full z-50 mt-1 max-h-[min(420px,70vh)] w-[min(28rem,calc(100vw-1rem))] rounded-lg border bg-popover text-popover-foreground shadow-lg max-md:fixed max-md:inset-x-2 max-md:top-auto max-md:w-auto"
          >
            <CommandEmpty>No reports or pages match.</CommandEmpty>
            {shownReports.length > 0 && (
              <CommandGroup heading={typed ? "Reports" : "Favourite reports"}>
                {shownReports.map((report) => (
                  <CommandItem key={report.id} value={`report-${report.id}`} onSelect={() => go(reportHref(report))} className="py-2">
                    {favoriteSet.has(report.id) ? (
                      <>
                        <Star className="mr-2 h-4 w-4 shrink-0 text-yellow-500" aria-hidden="true" />
                        <span className="sr-only">Favourite: </span>
                      </>
                    ) : (
                      <FileSpreadsheet className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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
                    <FolderClosed className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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
                  <CommandItem key={page.key} value={`page-${page.key}`} onSelect={() => go(page.href)} className="py-2">
                    <LayoutGrid className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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
