// The SQL that limits a query to "my students": a teacher's rostered students plus the
// students on their caseload. Pure string building from validated integers; nothing a
// report author or a browser sends reaches the SQL except a checked column name.
//
// Report authors write
//   @@mystudents(s.ID)        s.ID is a student's permanent ID
//   @@myclasses(m.SC, m.TN)   a school code and teacher number, e.g. on MST or ATT
//   @@tn                      the signed-in user's own teacher numbers (TCH.TN), e.g.
//                             `mst.TN = @@tn` or `stu.CU = @@tn`
// For a school-level user or an admin the first two become "1 = 1" (the school placeholder
// is what limits them); for a classroom-level user they become the conditions below.
// @@tn works the same way: for a classroom-level user `mst.TN = @@tn` becomes
// `mst.TN in (their teacher numbers)`, from the classes Aeries syncs at sign-in; for a
// school-level user or an admin the comparison becomes "1 = 1".
//
// @@tn carries no school code. A teacher with classes at two schools under different
// numbers is matched on either number at either school, so pair it with a school
// placeholder, or use @@myclasses(...) where that matters.
//
// Rosters in Aeries:
//   elementary  STU.CU is the student's teacher number
//   secondary   SEC (student sections) joined to MST (the section's teacher number)
// At secondary schools STU.CU is the counselor, so a counselor's "students" are their
// counselees.

import { parseCaseloadIds, userIsClassroomScoped } from "./dataScope";

export type ClassKey = { sc: number; tn: number };

/** Who "my students" are for one user. `null` wherever it is accepted means "no limit". */
export type StudentScope = { classes: ClassKey[]; caseloadIds: number[] };

type ScopeSource =
  | {
      admin?: boolean | null;
      roles?: readonly string[] | null;
      dataScope?: string | null;
      classes?: ReadonlyArray<{ sc: unknown; tn: unknown }> | null;
      caseloadStudents?: string | null;
    }
  | null
  | undefined;

/**
 * The limit that applies to this user: null for admins and school-level users (no
 * student limit), otherwise their classes and caseload. A classroom-level user with
 * neither sees no students.
 */
export function studentScopeFor(user: ScopeSource): StudentScope | null {
  if (!user || !userIsClassroomScoped(user)) return null;
  return { classes: classKeysOf(user.classes), caseloadIds: parseCaseloadIds(user.caseloadStudents) };
}

const isInt = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max;

/** School code and teacher number pairs from the session's class list, checked and once each. */
export function classKeysOf(classes: ReadonlyArray<{ sc: unknown; tn: unknown }> | null | undefined): ClassKey[] {
  const seen = new Map<string, ClassKey>();
  for (const item of classes ?? []) {
    const sc = Number(item.sc);
    const tn = Number(item.tn);
    if (isInt(sc, 32767) && isInt(tn, 32767)) seen.set(`${sc}:${tn}`, { sc, tn });
  }
  return [...seen.values()];
}

// A column reference: name or alias.name, optionally in brackets. Nothing else.
const COLUMN = String.raw`\[?[A-Za-z_][A-Za-z0-9_]*\]?(?:\.\[?[A-Za-z_][A-Za-z0-9_]*\]?)?`;
const MYSTUDENTS = new RegExp(String.raw`@@mystudents\s*\(\s*(${COLUMN})\s*\)`, "gi");
const MYCLASSES = new RegExp(String.raw`@@myclasses\s*\(\s*(${COLUMN})\s*,\s*(${COLUMN})\s*\)`, "gi");
const LEFTOVER = /@@(mystudents|myclasses)/i;

const pairs = (scColumn: string, tnColumn: string, classes: ClassKey[]) =>
  classes.map((key) => `(${scColumn} = ${key.sc} and ${tnColumn} = ${key.tn})`).join(" or ");

/** Condition on a school code column and a teacher number column. */
export function myClassesCondition(scColumn: string, tnColumn: string, scope: StudentScope | null): string {
  if (!scope) return "(1 = 1)";
  const classes = classKeysOf(scope.classes);
  return classes.length ? `(${pairs(scColumn, tnColumn, classes)})` : "(1 = 0)";
}

/** Condition on a permanent ID column. */
export function myStudentsCondition(idColumn: string, scope: StudentScope | null): string {
  if (!scope) return "(1 = 1)";
  const classes = classKeysOf(scope.classes);
  const ids = scope.caseloadIds.filter((id) => isInt(id, 2147483647));
  const parts: string[] = [];
  if (classes.length) {
    parts.push(
      `${idColumn} in (select ms_st.ID from STU ms_st where ms_st.DEL = 0 and (${pairs("ms_st.SC", "ms_st.CU", classes)}))`,
      `${idColumn} in (select ms_st.ID from SEC ms_se join MST ms_m on ms_m.SC = ms_se.SC and ms_m.SE = ms_se.SE ` +
        `join STU ms_st on ms_st.SC = ms_se.SC and ms_st.SN = ms_se.SN ` +
        `where ms_se.DEL = 0 and ms_m.DEL = 0 and ms_st.DEL = 0 and (${pairs("ms_m.SC", "ms_m.TN", classes)}))`
    );
  }
  if (ids.length) parts.push(`${idColumn} in (${ids.join(", ")})`);
  return parts.length ? `(${parts.join(" or ")})` : "(1 = 0)";
}

/** The teacher numbers in the session's class list, checked and once each. */
export function teacherNumbersOf(classes: ReadonlyArray<{ sc: unknown; tn: unknown }> | null | undefined): number[] {
  return [...new Set(classKeysOf(classes).map((key) => key.tn))];
}

// The three ways a report may compare a column with @@tn. Anything else is refused, because
// for an unlimited user the whole comparison is replaced, not just the placeholder.
const TN_COLUMN_EQUALS = new RegExp(String.raw`(${COLUMN})\s*=\s*@@tn\b`, "gi");
const TN_EQUALS_COLUMN = new RegExp(String.raw`@@tn\s*=\s*(${COLUMN})`, "gi");
const TN_COLUMN_IN = new RegExp(String.raw`(${COLUMN})\s+in\s*\(\s*@@tn\s*\)`, "gi");
const TN_LEFTOVER = /@@tn\b/i;

/**
 * Fill @@tn. `numbers` null means the user is not limited to their own students (an admin or
 * a school-level user): every comparison becomes "(1 = 1)" and the school placeholder is what
 * limits them. Otherwise the column must be one of their teacher numbers; with none it matches
 * nothing (-1), so the report returns no rows instead of running unlimited.
 */
export function applyTeacherNumberPlaceholder(sql: string, numbers: readonly number[] | null): string {
  if (!TN_LEFTOVER.test(sql)) return sql;
  const condition = (column: string) =>
    numbers === null ? "(1 = 1)" : `${column} in (${(numbers.length ? numbers : [-1]).join(", ")})`;
  const filled = sql
    .replace(TN_COLUMN_IN, (_match, column: string) => condition(column))
    .replace(TN_COLUMN_EQUALS, (_match, column: string) => condition(column))
    .replace(TN_EQUALS_COLUMN, (_match, column: string) => condition(column));
  if (TN_LEFTOVER.test(filled)) {
    throw new Error(
      "This report's @@tn is not written correctly. Compare it with a plain column: mst.TN = @@tn, @@tn = mst.TN or mst.TN in (@@tn)."
    );
  }
  return filled;
}

/**
 * Fill @@mystudents(...) and @@myclasses(...). A placeholder that is not written in the
 * form above is an error, never left in or dropped: the report would otherwise run
 * without its limit.
 */
export function applyStudentPlaceholders(sql: string, scope: StudentScope | null): string {
  if (!LEFTOVER.test(sql)) return sql;
  const filled = sql
    .replace(MYSTUDENTS, (_match, idColumn: string) => myStudentsCondition(idColumn, scope))
    .replace(MYCLASSES, (_match, scColumn: string, tnColumn: string) => myClassesCondition(scColumn, tnColumn, scope));
  if (LEFTOVER.test(filled)) {
    throw new Error(
      "This report's student limit is not written correctly. Use @@mystudents(alias.ID) or @@myclasses(alias.SC, alias.TN) with plain column names."
    );
  }
  return filled;
}

/** Whether the SQL uses a student placeholder in a form that can be filled. */
export function studentPlaceholdersAreValid(sql: string): boolean {
  try {
    applyTeacherNumberPlaceholder(applyStudentPlaceholders(sql, null), null);
    return true;
  } catch {
    return false;
  }
}
