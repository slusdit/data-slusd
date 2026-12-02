// Turning the snapshot queries' rows into what a card shows. Pure, so the arithmetic
// (rates, the chronic-absence share, which grading term is latest) is unit-tested.
import type { SnapshotMetricId } from "./homePrefs";

export type SnapshotCardData =
  | {
      status: "ok";
      id: SnapshotMetricId;
      /** the headline, e.g. "2,616" or "96.8%" */
      value: string;
      /** one line under the headline */
      detail: string;
      /** small labelled bars under the detail (enrollment by grade) */
      bars?: { label: string; value: number }[];
      /** a page with more on this number */
      href?: string;
    }
  | { status: "empty"; id: SnapshotMetricId; detail: string }
  | { status: "error"; id: SnapshotMetricId };

const whole = (n: number) => n.toLocaleString("en-US");
const percent = (part: number, total: number) =>
  total > 0 ? `${((part / total) * 100).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : "";
const num = (value: unknown) => {
  const n = typeof value === "bigint" ? Number(value) : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** Aeries grade level as people say it: -1 is TK, 0 is K. */
export function gradeLabel(gr: unknown): string {
  const n = Number(gr);
  if (n === -1) return "TK";
  if (n === 0) return "K";
  return String(gr);
}

/** Rows of { GR, N }, one per grade level. */
export function summarizeEnrollment(rows: readonly Record<string, unknown>[]): SnapshotCardData {
  const grades = rows
    .map((row) => ({ gr: Number(row.GR), n: num(row.N) }))
    .filter((row) => Number.isFinite(row.gr) && row.n > 0)
    .sort((a, b) => a.gr - b.gr);
  const total = grades.reduce((sum, row) => sum + row.n, 0);
  if (total === 0) return { status: "empty", id: "enrollment", detail: "No active students for this school and year." };
  return {
    status: "ok",
    id: "enrollment",
    value: whole(total),
    detail: grades.length === 1 ? `All in grade ${gradeLabel(grades[0].gr)}` : `Active students in ${grades.length} grade levels`,
    bars: grades.map((row) => ({ label: gradeLabel(row.gr), value: row.n })),
  };
}

export type AttendanceTotals = { students: number; enrolledDays: number; absentDays: number; eligible: number; chronic: number };

export function readAttendanceTotals(row: Record<string, unknown> | undefined): AttendanceTotals {
  return {
    students: num(row?.students),
    enrolledDays: num(row?.enrolledDays),
    absentDays: num(row?.absentDays),
    eligible: num(row?.eligible),
    chronic: num(row?.chronic),
  };
}

export function summarizeAttendance(totals: AttendanceTotals): SnapshotCardData {
  if (totals.enrolledDays === 0) {
    return { status: "empty", id: "attendance", detail: "No school days recorded yet for this school and year." };
  }
  return {
    status: "ok",
    id: "attendance",
    value: percent(totals.enrolledDays - totals.absentDays, totals.enrolledDays),
    detail: `${whole(totals.absentDays)} absences in ${whole(totals.enrolledDays)} student days, year to date`,
  };
}

export function summarizeChronic(totals: AttendanceTotals): SnapshotCardData {
  if (totals.eligible === 0) {
    return { status: "empty", id: "chronic", detail: "No students have been enrolled 31 school days yet." };
  }
  return {
    status: "ok",
    id: "chronic",
    value: whole(totals.chronic),
    detail: `${percent(totals.chronic, totals.eligible)} of ${whole(totals.eligible)} students enrolled 31+ days`,
  };
}

/** Grading terms in the order they happen in a year; a term not listed counts as earliest. */
const TERM_SEQUENCE = ["PRG1", "GRD1", "PRG2", "GRD2", "SEM1", "PRG3", "GRD3", "PRG4", "GRD4", "SEM2"];

export function latestGradeTerm(terms: readonly string[]): string | null {
  if (terms.length === 0) return null;
  return [...terms].sort((a, b) => TERM_SEQUENCE.indexOf(b.toUpperCase()) - TERM_SEQUENCE.indexOf(a.toUpperCase()) || b.localeCompare(a))[0];
}

/** Aeries year code to the Grade Distribution school year: 26 -> "2026-2027". */
export function gradeSchoolYear(dbYear: number): string {
  const start = 2000 + dbYear;
  return `${start}-${start + 1}`;
}

export function summarizeDfGrades(term: string | null, graded: unknown, withDf: unknown): SnapshotCardData {
  const total = num(graded);
  if (!term || total === 0) {
    return { status: "empty", id: "dfGrades", detail: "No grades are loaded for this school and year." };
  }
  const df = num(withDf);
  return {
    status: "ok",
    id: "dfGrades",
    value: whole(df),
    detail: `${percent(df, total)} of ${whole(total)} students with marks in ${term}`,
    href: "/gradedistribution",
  };
}
