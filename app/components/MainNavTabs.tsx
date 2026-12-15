"use client";

// The site's pages as tabs along the bottom of the header (Home, Grade Distribution,
// Document Upload and so on). They replace the "Quick actions" tiles the home page
// used to have.
//
// `pages` comes from navPagesFor (lib/navPages), so only pages the user's roles allow
// are listed; each page still checks access itself.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavPage } from "@/lib/navPages";

/** Reached from the user menu, not a tab. */
const NOT_TABS = ["profile"];

/** Addresses that belong to a tab without sitting under its href: a report or a category page is part of Reports. */
const ALSO_UNDER: Record<string, string[]> = { reports: ["/query"] };
const isUnder = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The tab the current address belongs to: the longest tab href it sits under. */
export function activeTabKey(pages: readonly NavPage[], pathname: string): string | null {
  let best: NavPage | null = null;
  for (const page of pages) {
    const under =
      (page.href === "/" ? pathname === "/" : isUnder(pathname, page.href)) ||
      (ALSO_UNDER[page.key] ?? []).some((href) => isUnder(pathname, href));
    if (under && (!best || page.href.length > best.href.length)) best = page;
  }
  return best?.key ?? null;
}

export default function MainNavTabs({ pages }: { pages: NavPage[] }) {
  const pathname = usePathname() ?? "/";
  const tabs = pages.filter((page) => !NOT_TABS.includes(page.key));
  if (tabs.length === 0) return null;
  const active = activeTabKey(tabs, pathname);

  return (
    <nav aria-label="Main">
      <ul className="no-scrollbar flex items-end gap-1 overflow-x-auto pt-1">
        {tabs.map((page) => {
          const current = page.key === active;
          return (
            <li key={page.key} className="shrink-0">
              <Link
                href={page.href}
                title={page.description}
                aria-current={current ? "page" : undefined}
                className={`inline-flex h-10 items-center whitespace-nowrap rounded-t-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-trim ${
                  current
                    ? "bg-background text-primary"
                    : "text-title-foreground/85 hover:bg-title-foreground/10 hover:text-title-foreground"
                }`}
              >
                {page.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
