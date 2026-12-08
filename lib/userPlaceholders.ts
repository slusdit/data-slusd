// What a report's @@asc and @@tn placeholders are filled with for one user, for showing on
// the admin Users tab. Pure, and built from the same rules the reports use
// (resolveSchoolScope, teacherNumbersOf), so the grid cannot drift from what runs.
import { resolveSchoolScope } from "./authorization";
import { classKeysOf, teacherNumbersOf, type ClassKey } from "./studentScope";

export type PlaceholderUser = {
  admin?: boolean | null;
  roles?: readonly string[] | null;
  /** school codes the user is assigned */
  schools?: ReadonlyArray<string | number> | null;
  /** the school picker; 0 = every school they may see */
  activeSchool?: number | null;
  /** the classes Aeries linked at sign-in */
  classes?: ReadonlyArray<{ sc: unknown; tn: unknown }> | null;
};

export type PlaceholderValues = {
  /** @@asc: null = every school in the district (an admin on "all schools"), else these codes */
  asc: string[] | null;
  /** @@tn: the user's teacher numbers; empty when Aeries has linked no class */
  tn: number[];
  /** the school each teacher number belongs to */
  classes: ClassKey[];
};

export function placeholderValuesFor(user: PlaceholderUser): PlaceholderValues {
  const asc = resolveSchoolScope({
    admin: user.admin,
    roles: user.roles,
    schools: (user.schools ?? []).map(String),
    activeSchool: user.activeSchool ?? 0,
  });
  return { asc, tn: teacherNumbersOf(user.classes), classes: classKeysOf(user.classes) };
}

/** @@asc as text for a cell, search and the CSV export. */
export function ascText(values: PlaceholderValues): string {
  if (values.asc === null) return "All schools";
  return values.asc.length ? values.asc.join(", ") : "None";
}

/** @@tn as text for a cell, search and the CSV export; "" when there is none. */
export function tnText(values: PlaceholderValues): string {
  return values.tn.join(", ");
}
