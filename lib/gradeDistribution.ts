// Grade distribution page: filter rules and row shaping, kept free of React so they
// can be unit tested (lib/gradeDistribution.test.ts).
//
// Filters come in two kinds:
//
//   scope filters   school year, term, schools, periods and the student groups.
//                   They change what the server counts, so changing one re-runs
//                   aggregateTeacherGradeSummaries.
//   client filters  departments, courses and teachers. They only pick rows out of
//                   what the server returned, so they filter in the browser and the
//                   dropdowns can keep offering every other value in scope.

/** Reporting terms in calendar order. */
export const TERM_ORDER = [
  "PRG1",
  "GRD1",
  "PRG2",
  "GRD2",
  "SEM1",
  "PRG3",
  "GRD3",
  "PRG4",
  "GRD4",
  "SEM2",
];

/** One teacher / course / term line, as returned by aggregateTeacherGradeSummaries. */
export type GradeRow = {
  sc: number;
  tn: string;
  teacherName: string;
  department: string;
  courseTitle: string;
  term: string;
  schoolYear: string;
  aCount: number;
  bCount: number;
  cCount: number;
  dCount: number;
  fCount: number;
  otherCount: number;
  totalGrades: number;
  aPercent: number;
  bPercent: number;
  cPercent: number;
  dPercent: number;
  fPercent: number;
  otherPercent: number;
};

export type GradeFilters = {
  // scope (server)
  schoolYear: string[];
  terms: string[];
  schools: string[];
  periods: string[];
  gender: string[];
  ell: string[];
  specialEd: string[];
  ard: string[];
  // client
  departments: string[];
  courses: string[];
  teachers: string[];
};

export type GradeFilterKey = keyof GradeFilters;

export const SCOPE_FILTER_KEYS = [
  "schoolYear",
  "terms",
  "schools",
  "periods",
  "gender",
  "ell",
  "specialEd",
  "ard",
] as const satisfies readonly GradeFilterKey[];

export const CLIENT_FILTER_KEYS = ["departments", "courses", "teachers"] as const satisfies readonly GradeFilterKey[];
export type ClientFilterKey = (typeof CLIENT_FILTER_KEYS)[number];

const CLIENT_FIELD: Record<ClientFilterKey, "department" | "courseTitle" | "teacherName"> = {
  departments: "department",
  courses: "courseTitle",
  teachers: "teacherName",
};

export function emptyFilters(overrides: Partial<GradeFilters> = {}): GradeFilters {
  return {
    schoolYear: [],
    terms: [],
    schools: [],
    periods: [],
    gender: [],
    ell: [],
    specialEd: [],
    ard: [],
    departments: [],
    courses: [],
    teachers: [],
    ...overrides,
  };
}

/** Identifies a server query: two filter sets with the same key need the same rows. */
export function scopeKey(filters: GradeFilters): string {
  return JSON.stringify(SCOPE_FILTER_KEYS.map((key) => [...filters[key]].sort()));
}

/** A term and a school are needed before the server is asked for anything. */
export function canQuery(filters: GradeFilters): boolean {
  return filters.terms.length > 0 && filters.schools.length > 0;
}

/** The page shows data once a term, a school and a course or teacher are chosen. */
export function hasRequiredSelection(filters: GradeFilters): boolean {
  return canQuery(filters) && (filters.courses.length > 0 || filters.teachers.length > 0);
}

/** Arguments for aggregateTeacherGradeSummaries. The student groups are single-select. */
export function toQueryParams(filters: GradeFilters) {
  const first = (values: string[]) => (values.length > 0 ? values[0] : undefined);
  const scs = filters.schools.map((s) => parseInt(s, 10)).filter((n) => !Number.isNaN(n));
  return {
    schoolYear: first(filters.schoolYear),
    terms: filters.terms.length > 0 ? filters.terms : undefined,
    scs: scs.length > 0 ? scs : undefined,
    periods: filters.periods.length > 0 ? filters.periods : undefined,
    genderStatus: first(filters.gender),
    ellStatus: first(filters.ell),
    specialEdStatus: first(filters.specialEd),
    ardStatus: first(filters.ard),
  };
}

/**
 * Rows matching the school, department, course and teacher selections.
 * `exclude` leaves one client filter out, which is how a dropdown's own options are
 * worked out: everything the other filters still allow.
 */
export function applyClientFilters(rows: GradeRow[], filters: GradeFilters, exclude?: ClientFilterKey): GradeRow[] {
  const schools = filters.schools.length > 0 ? new Set(filters.schools) : null;
  const active = CLIENT_FILTER_KEYS.filter((key) => key !== exclude && filters[key].length > 0).map(
    (key) => [CLIENT_FIELD[key], new Set(filters[key])] as const
  );
  if (!schools && active.length === 0) return rows;
  return rows.filter(
    (row) => (!schools || schools.has(String(row.sc))) && active.every(([field, allowed]) => allowed.has(row[field]))
  );
}

/** Values a client-filter dropdown should offer, sorted, always including what is selected. */
export function facetOptions(rows: GradeRow[], filters: GradeFilters, key: ClientFilterKey): string[] {
  const field = CLIENT_FIELD[key];
  const values = new Set<string>(filters[key]);
  for (const row of applyClientFilters(rows, filters, key)) {
    if (row[field]) values.add(row[field]);
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

/**
 * Drop department, course and teacher selections that no longer exist in the rows
 * (for example after changing term). Returns the same object when nothing changed.
 */
export function pruneClientSelections(filters: GradeFilters, rows: GradeRow[]): GradeFilters {
  let next = filters;
  for (const key of CLIENT_FILTER_KEYS) {
    if (filters[key].length === 0) continue;
    const field = CLIENT_FIELD[key];
    const present = new Set(rows.map((row) => row[field]));
    const kept = filters[key].filter((value) => present.has(value));
    if (kept.length !== filters[key].length) next = { ...next, [key]: kept };
  }
  return next;
}

/** Calendar order for known terms; anything else after them, alphabetically. */
export function sortTerms(terms: string[]): string[] {
  const rank = (term: string) => {
    const index = TERM_ORDER.indexOf(term);
    return index === -1 ? TERM_ORDER.length : index;
  };
  return [...new Set(terms)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** The latest known reporting term in the list, or the last one if none is known. */
export function latestTerm(terms: string[]): string | undefined {
  const sorted = sortTerms(terms);
  const known = sorted.filter((term) => TERM_ORDER.includes(term));
  return known.length > 0 ? known[known.length - 1] : sorted[sorted.length - 1];
}

/** Stable grid row id: the columns the server groups by. */
export function gradeRowId(row: GradeRow): string {
  return [row.schoolYear, row.term, row.sc, row.tn, row.teacherName, row.department, row.courseTitle].join("|");
}

/** Chart title describing the current selection. */
export function gradeChartTitle(filters: GradeFilters): string {
  const oneOrMany = (values: string[], many: string, one: (value: string) => string) =>
    values.length === 1 ? one(values[0]) : values.length > 1 ? many : "";

  const groups = [
    filters.ell.length > 0 ? `ELL: ${filters.ell.join(", ")}` : "",
    filters.specialEd.length > 0 ? `SpEd: ${filters.specialEd.join(", ")}` : "",
    filters.ard.length > 0 ? `Race: ${filters.ard.join(", ")}` : "",
    filters.gender.length > 0
      ? `Gender: ${filters.gender.includes("M") ? "Male" : filters.gender.includes("F") ? "Female" : "Other"}`
      : "",
  ].filter(Boolean);

  return [
    "Grade Distribution by Teacher",
    oneOrMany(filters.departments, " - Multiple Departments", (v) => ` - ${v}`),
    oneOrMany(filters.courses, " for Multiple Courses", (v) => ` for ${v}`),
    oneOrMany(filters.terms, " (Multiple Terms)", (v) => ` (${v})`),
    groups.length > 0 ? ` ${groups.join(" / ")}` : "",
  ].join("");
}

// ---------------------------------------------------------------------------
// Chart shaping
// ---------------------------------------------------------------------------

export const GRADE_BANDS = [
  { key: "a", label: "A" },
  { key: "b", label: "B" },
  { key: "c", label: "C" },
  { key: "d", label: "D" },
  { key: "f", label: "F" },
  { key: "other", label: "Other" },
] as const;

export type GradeBandKey = (typeof GRADE_BANDS)[number]["key"];

export const bandPercent = (row: GradeRow, band: GradeBandKey): number => Number(row[`${band}Percent`]) || 0;
export const bandCount = (row: GradeRow, band: GradeBandKey): number => Number(row[`${band}Count`]) || 0;

/**
 * A label per row for a chart axis. The teacher's name when it is enough to tell the
 * rows apart; otherwise the course, then the term and school, are added.
 */
export function gradeRowLabels(rows: GradeRow[]): string[] {
  const candidates: ((row: GradeRow) => string)[] = [
    (row) => row.teacherName,
    (row) => `${row.teacherName} · ${row.courseTitle}`,
    (row) => `${row.teacherName} · ${row.courseTitle} · ${row.term}`,
    (row) => `${row.teacherName} · ${row.courseTitle} · ${row.term} · ${row.sc}`,
  ];
  for (const label of candidates) {
    const labels = rows.map(label);
    if (new Set(labels).size === labels.length) return labels;
  }
  // identical on every column the server groups by cannot happen; number them to be safe
  return rows.map((row, index) => `${candidates[3](row)} (${index + 1})`);
}

export type GradeHeatmapCell = {
  label: string;
  grade: string;
  percent: number;
  count: number;
  total: number;
};

/** One cell per row and grade band, for the heatmap view. */
export function gradeHeatmapCells(rows: GradeRow[]): GradeHeatmapCell[] {
  const labels = gradeRowLabels(rows);
  return rows.flatMap((row, index) =>
    GRADE_BANDS.map((band) => ({
      label: labels[index],
      grade: band.label,
      percent: bandPercent(row, band.key),
      count: bandCount(row, band.key),
      total: Number(row.totalGrades) || 0,
    }))
  );
}
