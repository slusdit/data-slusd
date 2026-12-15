// What a user can change about their own home page, and the rules for reading it back.
// Pure helpers: the saved JSON is treated as untrusted (it may be from an older version,
// hand-edited or empty) and is always passed through a normalizer before use.

export const HOME_SECTIONS = [
  { id: "snapshot", label: "School snapshot", description: "Small numbers beside the greeting, always in the top row" },
  { id: "recent", label: "Recently viewed", description: "The last reports opened in this browser" },
  { id: "favorites", label: "Favorites", description: "Your starred reports" },
  { id: "categories", label: "Browse by category", description: "Report categories with counts" },
] as const;
// The tools a user's roles allow (grade distribution, document upload and so on) used
// to be a "Quick actions" section here; they are the tabs in the header now
// (app/components/MainNavTabs.tsx). A saved "quickActions" entry is dropped on read.

export type HomeSectionId = (typeof HOME_SECTIONS)[number]["id"];

export const SNAPSHOT_METRICS = [
  {
    id: "enrollment",
    label: "Enrollment",
    definition:
      "Active students today (not deleted, no inactive tag), leaving out grades -2, 14, 17 and 18 and programs K and N: the same rule as the Daily Enrollment (ADA) report.",
  },
  {
    id: "attendance",
    label: "Attendance rate",
    definition:
      "Days attended divided by days enrolled, this school year through yesterday, for currently active students. A day counts as absent when its all-day code is one Aeries does not count as present (unverified, excused, medical, unexcused, cutting, suspended). Tardies count as present.",
  },
  {
    id: "chronic",
    label: "Chronic absence",
    definition:
      "Active students absent on 10% or more of their enrolled days this year, among those enrolled 31 school days or more. Absences are counted as for the attendance rate (excused, unexcused and suspensions all count).",
  },
  {
    id: "dfGrades",
    label: "D and F grades",
    definition:
      "Students with at least one D or F mark (including + and -) in the latest grading term loaded into Grade Distribution, out of students with any mark that term.",
  },
] as const;

export type SnapshotMetricId = (typeof SNAPSHOT_METRICS)[number]["id"];

export type Toggle<T extends string> = { id: T; visible: boolean };

export type HomePrefs = {
  /** sections top to bottom */
  sections: Toggle<HomeSectionId>[];
  /** snapshot cards left to right */
  metrics: Toggle<SnapshotMetricId>[];
  /** favourites with a chart: draw the chart, or list them compactly */
  favoritesStyle: "charts" | "list";
  /** the greeting line with the school and year */
  greeting: boolean;
};

export const DEFAULT_HOME_PREFS: HomePrefs = {
  sections: HOME_SECTIONS.map((section) => ({ id: section.id, visible: true })),
  metrics: SNAPSHOT_METRICS.map((metric) => ({ id: metric.id, visible: true })),
  favoritesStyle: "charts",
  greeting: true,
};

/** Saved toggles in their saved order, minus unknown or repeated ids, plus any new ones (visible) at the end. */
function normalizeToggles<T extends string>(raw: unknown, known: readonly T[]): Toggle<T>[] {
  const result: Toggle<T>[] = [];
  const seen = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const id = item && typeof item === "object" ? (item as { id?: unknown }).id : undefined;
      if (typeof id !== "string" || seen.has(id) || !(known as readonly string[]).includes(id)) continue;
      seen.add(id);
      result.push({ id: id as T, visible: (item as { visible?: unknown }).visible !== false });
    }
  }
  for (const id of known) if (!seen.has(id)) result.push({ id, visible: true });
  return result;
}

export function normalizeHomePrefs(raw: unknown): HomePrefs {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    sections: normalizeToggles(value.sections, HOME_SECTIONS.map((section) => section.id)),
    metrics: normalizeToggles(value.metrics, SNAPSHOT_METRICS.map((metric) => metric.id)),
    favoritesStyle: value.favoritesStyle === "list" ? "list" : "charts",
    greeting: value.greeting !== false,
  };
}

/** Move one entry up (-1) or down (+1); unchanged at either end or for an unknown id. */
export function moveItem<T extends { id: string }>(list: readonly T[], id: string, direction: -1 | 1): T[] {
  const from = list.findIndex((item) => item.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function setVisible<T extends string>(list: readonly Toggle<T>[], id: T, visible: boolean): Toggle<T>[] {
  return list.map((item) => (item.id === id ? { ...item, visible } : item));
}

// ---------------------------------------------------------------------------
// Favourite order
// ---------------------------------------------------------------------------

const MAX_ORDER_IDS = 500;

/** A saved order as a clean list of ids (strings, no repeats). */
export function normalizeFavoriteOrder(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64);
  return [...new Set(ids)].slice(0, MAX_ORDER_IDS);
}

/**
 * Favourites in the user's order. Ones not in the saved order (starred since) keep
 * their existing order after the arranged ones; ids no longer starred are ignored.
 */
export function orderFavorites<T extends { id: string }>(favorites: readonly T[], order: readonly string[]): T[] {
  const position = new Map(order.map((id, index) => [id, index]));
  return favorites
    .map((favorite, index) => ({ favorite, index, rank: position.get(favorite.id) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.favorite);
}

// ---------------------------------------------------------------------------
// Who sees which snapshot card
// ---------------------------------------------------------------------------

type RoleUser = { admin?: boolean | null; roles?: readonly string[] | null } | null | undefined;
const hasAnyRole = (user: RoleUser, roles: readonly string[]) => (user?.roles ?? []).some((role) => roles.includes(role));

/** School leadership: attendance and chronic absence totals for a school. */
const ATTENDANCE_ROLES = ["SUPERADMIN", "SITEADMIN", "PRINCIPAL", "DIRECTOR"];
/** The same roles as the Grade Distribution page (app/gradedistribution/layout.tsx). */
const GRADE_ROLES = ["GRADEDISTRIBUTION", "SUPERADMIN", "PRINCIPAL"];

/**
 * The snapshot cards a user may have. Enrollment is open to every signed-in user
 * (for their own schools); the others follow the roles above. A card the user turned
 * on but may not have is simply not loaded.
 */
export function snapshotMetricsFor(user: RoleUser): SnapshotMetricId[] {
  if (!user) return [];
  const admin = Boolean(user.admin);
  return SNAPSHOT_METRICS.map((metric) => metric.id).filter((id) => {
    if (id === "enrollment") return true;
    if (id === "dfGrades") return admin || hasAnyRole(user, GRADE_ROLES);
    return admin || hasAnyRole(user, ATTENDANCE_ROLES);
  });
}

// ---------------------------------------------------------------------------
// Start page
// ---------------------------------------------------------------------------

/**
 * The page a user opens first: their own choice, else their primary role's default,
 * else home (null). A choice the user can no longer open is skipped, never followed.
 */
export function resolveStartPage(
  choices: { user?: string | null; role?: string | null },
  allowedPages: readonly { key: string; href: string }[]
): { key: string; href: string } | null {
  for (const key of [choices.user, choices.role]) {
    if (!key) continue;
    if (key === "home") return null;
    const page = allowedPages.find((candidate) => candidate.key === key);
    if (page) return page;
  }
  return null;
}
