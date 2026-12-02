// Report search for the command palette and the home page.
//
// It ranks whatever list it is given and has no access to anything else. Callers pass
// the list from getReportCatalogueFor (lib/reportCatalogue), which the server has
// already cut down to the reports the signed-in user may open, so a report the user
// cannot open is never in the browser to be found. Only the name, description and
// category label are searched; the catalogue does not carry the report's SQL.

export type SearchableReport = {
  id: string;
  name: string;
  description?: string | null;
  category?: { label: string; value: string } | null;
};

/** Where a report matched; lower is better. */
const RANK = {
  nameExact: 0,
  nameStart: 1,
  nameWordStart: 2,
  nameContains: 3,
  nameAllWords: 4,
  category: 5,
  description: 6,
} as const;

const normalize = (text: string | null | undefined) =>
  (text ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function rank(report: SearchableReport, query: string, words: string[]): number | null {
  const name = normalize(report.name);
  if (name === query) return RANK.nameExact;
  if (name.startsWith(query)) return RANK.nameStart;
  if (name.split(/[^a-z0-9]+/).some((word) => word.startsWith(query))) return RANK.nameWordStart;
  if (name.includes(query)) return RANK.nameContains;
  if (words.length > 1 && words.every((word) => name.includes(word))) return RANK.nameAllWords;

  const category = normalize(report.category?.label);
  if (category.includes(query)) return RANK.category;

  // every word somewhere in the name, category or description
  const everything = `${name} ${category} ${normalize(report.description)}`;
  if (words.every((word) => everything.includes(word))) return RANK.description;
  return null;
}

/**
 * Reports matching the query, best first; ties keep alphabetical order.
 * An empty query matches nothing: callers decide what to show before typing.
 */
export function searchReports<T extends SearchableReport>(reports: readonly T[], query: string, limit = 20): T[] {
  const q = normalize(query);
  if (!q) return [];
  const words = q.split(" ");

  const hits: { report: T; rank: number }[] = [];
  for (const report of reports) {
    const r = rank(report, q, words);
    if (r !== null) hits.push({ report, rank: r });
  }
  hits.sort((a, b) => a.rank - b.rank || a.report.name.localeCompare(b.report.name));
  return hits.slice(0, limit).map((hit) => hit.report);
}

/** Link to a report page. */
export function reportHref(report: SearchableReport): string {
  return `/query/${encodeURIComponent(report.category?.value ?? "uncategorized")}/${report.id}`;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export type ReportCategory = { label: string; value: string };
export const UNCATEGORIZED = "uncategorized";

/** Link to the page listing one category's reports. */
export function categoryHref(value: string): string {
  return `/query/${encodeURIComponent(value)}`;
}

/**
 * Categories with how many of the given reports each holds, in the order given.
 * A category with no reports for this user is left out; reports without a category,
 * or in one not in the list, are counted under their own entry at the end.
 */
export function countReportsByCategory(
  reports: readonly SearchableReport[],
  categories: readonly ReportCategory[]
): (ReportCategory & { count: number })[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const report of reports) {
    const value = report.category?.value ?? UNCATEGORIZED;
    const entry = counts.get(value) ?? { label: report.category?.label ?? "Uncategorized", count: 0 };
    entry.count += 1;
    counts.set(value, entry);
  }
  const listed = categories
    .filter((category) => counts.has(category.value))
    .map((category) => ({ label: category.label, value: category.value, count: counts.get(category.value)!.count }));
  const known = new Set(listed.map((category) => category.value));
  const rest = [...counts.entries()]
    .filter(([value]) => !known.has(value))
    .map(([value, entry]) => ({ label: entry.label, value, count: entry.count }));
  return [...listed, ...rest];
}
