// Turns the Interventions page's Aeries rows (lib/interventionsSql.ts) into what the grid
// shows: one row per student per term in which something was recorded. Pure, so the
// rules are unit-tested.

export type InterventionRow = {
  id: number;
  sc: number;
  firstName: string;
  lastName: string;
  /** as shown: "K", "TK" or the grade number */
  grade: string;
  /** "Q1".."Q4" at schools with four terms, "T1".."T3" at schools with three */
  quarter: string;
  /** F marks on the term's progress report; null where the school has no letter grades */
  progressReportFs: number | null;
  /** F marks on the term's report card; null where the school has no letter grades */
  finalGradeFs: number | null;
  /** latest STAR level this year, "Level 1".."Level 4"; "" when not tested */
  elaStarBand: string;
  mathStarBand: string;
  referrals: number;
  suspensionDays: number;
  /** highest tier recorded in the term: 0 none, 1 recorded without a tier, 2, 3 */
  academicInterventionLevel: number;
  behavioralInterventionLevel: number;
  attendanceInterventionLevel: number;
  isSped: boolean;
  isEL: boolean;
  costReferralSubmitted: boolean;
};

type Raw = Record<string, unknown>;

const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const text = (value: unknown): string => (value === null || value === undefined ? "" : String(value).trim());

// ---------------------------------------------------------------------------
// Grade reporting windows
// ---------------------------------------------------------------------------

export type GradeWindow = { mark: number; term: string; kind: "progress" | "final" };

const ORDINALS: [RegExp, string][] = [
  [/\b(1st|first)\b/i, "1"],
  [/\b(2nd|second)\b/i, "2"],
  [/\b(3rd|third)\b/i, "3"],
  [/\b(4th|fourth)\b/i, "4"],
];

/**
 * What one reporting window is, from its GRP description: "1st Quarter Progress Report"
 * is term 1's progress report, "2ND QTR Report Card" is term 2's final. Semester windows
 * and windows with no description (elementary schools) are not counted.
 */
export function describeGradeWindow(mark: number, description: unknown): GradeWindow | null {
  const label = text(description);
  if (!label || /\bsem(ester)?\b/i.test(label)) return null;
  const term = ORDINALS.find(([pattern]) => pattern.test(label))?.[1];
  if (!term) return null;
  return { mark, term, kind: /\b(progress|prg)\b/i.test(label) ? "progress" : "final" };
}

/** A school's windows from its GRP row (T1..T12). */
export function gradeWindowsOf(row: Raw): GradeWindow[] {
  const windows: GradeWindow[] = [];
  for (let mark = 1; mark <= 12; mark++) {
    const window = describeGradeWindow(mark, row[`T${mark}`]);
    if (window) windows.push(window);
  }
  return windows;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

export function formatStarLevel(level: unknown): string {
  const n = Number(level);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? `Level ${n}` : "";
}

export function formatGradeLevel(gr: unknown): string {
  if (gr === null || gr === undefined || gr === "") return "";
  const n = Number(gr);
  if (n === 0) return "K";
  if (n < 0) return "TK";
  return String(n);
}

export type InterventionSources = {
  /** STUDENTS_SQL */
  students: Raw[];
  /** TERMS_SQL */
  terms: Raw[];
  /** GRADE_WINDOWS_SQL */
  gradeWindows: Raw[];
  /** GRADES_SQL */
  grades: Raw[];
  /** DISCIPLINE_SQL */
  discipline: Raw[];
  /** INTERVENTIONS_SQL */
  interventions: Raw[];
};

type Signals = {
  progressFs: number;
  finalFs: number;
  referrals: number;
  suspensionDays: number;
  academic: number;
  behavioral: number;
  attendance: number;
  cost: boolean;
};

const emptySignals = (): Signals => ({
  progressFs: 0,
  finalFs: 0,
  referrals: 0,
  suspensionDays: 0,
  academic: 0,
  behavioral: 0,
  attendance: 0,
  cost: false,
});

const hasSignal = (s: Signals) =>
  s.progressFs > 0 || s.finalFs > 0 || s.referrals > 0 || s.suspensionDays > 0 || s.academic > 0 || s.behavioral > 0 || s.attendance > 0 || s.cost;

/**
 * One row per student per term in which there is something to show: an F, a referral, a
 * suspension, an intervention record or a COST referral. A student with nothing recorded
 * is not listed. Sorted by name, then term.
 */
export function buildInterventionRows(sources: InterventionSources): InterventionRow[] {
  const students = new Map<number, Raw>();
  for (const row of sources.students) students.set(num(row.ID), row);

  // how many terms each school has (for the Q/T label), and which schools give letter grades
  const termsBySchool = new Map<number, Set<string>>();
  for (const row of sources.terms) {
    const sc = num(row.SC);
    if (!termsBySchool.has(sc)) termsBySchool.set(sc, new Set());
    termsBySchool.get(sc)!.add(text(row.TM));
  }
  const windowsBySchool = new Map<number, GradeWindow[]>();
  for (const row of sources.gradeWindows) {
    const windows = gradeWindowsOf(row);
    if (windows.length > 0) windowsBySchool.set(num(row.SC), windows);
  }

  const signals = new Map<string, Signals>();
  const at = (id: number, term: string): Signals => {
    const key = `${id}|${term}`;
    let entry = signals.get(key);
    if (!entry) {
      entry = emptySignals();
      signals.set(key, entry);
    }
    return entry;
  };

  for (const row of sources.grades) {
    const id = num(row.ID);
    const student = students.get(id);
    if (!student) continue;
    for (const window of windowsBySchool.get(num(student.SC)) ?? []) {
      const count = num(row[`F${window.mark}`]);
      if (count <= 0) continue;
      const entry = at(id, window.term);
      if (window.kind === "progress") entry.progressFs += count;
      else entry.finalFs += count;
    }
  }
  for (const row of sources.discipline) {
    const id = num(row.ID);
    if (!students.has(id)) continue;
    const entry = at(id, text(row.TM));
    entry.referrals += num(row.REFERRALS);
    entry.suspensionDays += num(row.SUSDAYS);
    entry.cost ||= num(row.COST) > 0;
  }
  for (const row of sources.interventions) {
    const id = num(row.ID);
    if (!students.has(id)) continue;
    const entry = at(id, text(row.TM));
    entry.academic = Math.max(entry.academic, num(row.ACADEMIC));
    entry.behavioral = Math.max(entry.behavioral, num(row.BEHAVIORAL));
    entry.attendance = Math.max(entry.attendance, num(row.ATTENDANCE));
    entry.cost ||= num(row.COST) > 0;
  }

  const rows: InterventionRow[] = [];
  for (const [key, entry] of signals) {
    if (!hasSignal(entry)) continue;
    const [idText, term] = key.split("|");
    const student = students.get(Number(idText))!;
    const sc = num(student.SC);
    const lettered = windowsBySchool.has(sc);
    const prefix = (termsBySchool.get(sc)?.size ?? 4) === 3 ? "T" : "Q";
    rows.push({
      id: num(student.ID),
      sc,
      firstName: text(student.FN),
      lastName: text(student.LN),
      grade: formatGradeLevel(student.GR),
      quarter: `${prefix}${term}`,
      progressReportFs: lettered ? entry.progressFs : null,
      finalGradeFs: lettered ? entry.finalFs : null,
      // reading, or early literacy for students too young for the reading test
      elaStarBand: formatStarLevel(student.READING) || formatStarLevel(student.EARLYLIT),
      mathStarBand: formatStarLevel(student.MATH),
      referrals: entry.referrals,
      suspensionDays: Math.round(entry.suspensionDays * 10) / 10,
      academicInterventionLevel: entry.academic,
      behavioralInterventionLevel: entry.behavioral,
      attendanceInterventionLevel: entry.attendance,
      isSped: num(student.SPED) > 0,
      isEL: num(student.EL) > 0,
      costReferralSubmitted: entry.cost,
    });
  }
  return rows.sort(
    (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName) || a.id - b.id || a.quarter.localeCompare(b.quarter)
  );
}
