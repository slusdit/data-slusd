// How much student data a user may see, and whether a report's SQL is limited enough
// for them. Pure (no session, database or Next imports) so the rules are unit-tested.
//
//   district   admins only: every school
//   school     the user's assigned schools (the default)
//   classroom  only the user's own students: anyone rostered in one of their classes,
//              plus the students on their caseload
//
// A report is "limited" by the placeholders in its SQL, which lib/aeries fills from the
// session. A report with no placeholder returns the same rows to everyone, so nobody
// but an admin may run it unless a query editor marked it district-wide on purpose.

/** What a role says about scope. "inherit" roles (feature roles such as AIQUERY) say nothing. */
export const ROLE_DATA_SCOPES = ["inherit", "school", "classroom"] as const;
export type RoleDataScope = (typeof ROLE_DATA_SCOPES)[number];
export type UserDataScope = "school" | "classroom";

export const ROLE_DATA_SCOPE_LABELS: Record<RoleDataScope, string> = {
  inherit: "No effect",
  school: "Whole school",
  classroom: "Own students only",
};

export function normalizeRoleDataScope(value: unknown): RoleDataScope {
  return (ROLE_DATA_SCOPES as readonly string[]).includes(value as string) ? (value as RoleDataScope) : "inherit";
}

/**
 * A user's scope from their roles: the widest one any role states. Roles that state
 * nothing do not count; a user whose roles all state nothing is school-level, as before.
 */
export function resolveUserDataScope(roleScopes: ReadonlyArray<string | null | undefined>): UserDataScope {
  const stated = roleScopes.map(normalizeRoleDataScope).filter((scope) => scope !== "inherit");
  if (stated.length === 0) return "school";
  return stated.includes("school") ? "school" : "classroom";
}

type ScopeUser = { admin?: boolean | null; roles?: readonly string[] | null; dataScope?: string | null } | null | undefined;

const isAdmin = (user: ScopeUser) => Boolean(user?.admin) || (user?.roles ?? []).includes("SUPERADMIN");

/** True for a signed-in non-admin whose roles limit them to their own students. */
export function userIsClassroomScoped(user: ScopeUser): boolean {
  if (!user || isAdmin(user)) return false;
  return user.dataScope === "classroom";
}

// ---------------------------------------------------------------------------
// What a report's SQL is limited by
// ---------------------------------------------------------------------------

const SCHOOL_PLACEHOLDER = /@@(asc|sc|psc)\b/i;
const STUDENT_PLACEHOLDER = /@@(mystudents|myclasses)\s*\(|@@tn\b/i;

export type ReportLimits = {
  /** uses @@asc, @@sc or @@psc: rows are limited to the user's schools */
  school: boolean;
  /** uses @@mystudents(...), @@myclasses(...) or @@tn: rows are limited to a teacher's own students */
  students: boolean;
};

export function reportLimits(sql: string | null | undefined): ReportLimits {
  const text = sql ?? "";
  return { school: SCHOOL_PLACEHOLDER.test(text), students: STUDENT_PLACEHOLDER.test(text) };
}

export type ScopedReport = { query?: string | null; districtWide?: boolean | null };

/**
 * Whether the report is limited enough for this user to run. Admins always may. A report
 * marked district-wide is the same for everyone by design. Otherwise a classroom-level
 * user needs a report limited to their students, and anyone else one limited by school.
 * SQL that is missing counts as not limited, so the answer is no.
 */
export function reportScopeAllows(user: ScopeUser, report: ScopedReport | null | undefined): boolean {
  if (!user || !report) return false;
  if (isAdmin(user)) return true;
  if (report.districtWide) return true;
  const limits = reportLimits(report.query);
  return userIsClassroomScoped(user) ? limits.students : limits.school;
}

export type ReportScopeKind = "district" | "school-and-students" | "school" | "students" | "none";

/** For the admin Reports tab: what limits a report, in one value. */
export function reportScopeKind(report: ScopedReport): ReportScopeKind {
  if (report.districtWide) return "district";
  const limits = reportLimits(report.query);
  if (limits.school && limits.students) return "school-and-students";
  if (limits.school) return "school";
  if (limits.students) return "students";
  return "none";
}

export const REPORT_SCOPE_TEXT: Record<ReportScopeKind, string> = {
  district: "District-wide (marked)",
  "school-and-students": "School, and own students for teachers",
  school: "School",
  students: "Own students only",
  none: "Not limited (admins only)",
};

// ---------------------------------------------------------------------------
// Caseload: student permanent IDs typed on the admin Users tab
// ---------------------------------------------------------------------------

export const MAX_CASELOAD_STUDENTS = 500;

/** Permanent IDs from free text ("1001, 1002" or one per line): positive ints, once each. */
export function parseCaseloadIds(text: string | null | undefined): number[] {
  const ids = new Set<number>();
  for (const part of String(text ?? "").split(/[\s,;]+/)) {
    if (!/^\d{1,10}$/.test(part)) continue;
    const id = Number(part);
    if (id > 0 && id <= 2147483647) ids.add(id);
    if (ids.size >= MAX_CASELOAD_STUDENTS) break;
  }
  return [...ids];
}

/** The stored form: "1001, 1002", or null when there are none. */
export function formatCaseloadIds(text: string | null | undefined): string | null {
  const ids = parseCaseloadIds(text);
  return ids.length ? ids.join(", ") : null;
}
