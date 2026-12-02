// The short student record shown on the student page and in the student side panel.
// Pure helpers only (no database, no session), so the rule for who may see a student
// and the shape sent to the browser are in one place and unit-tested.

export type StudentSummary = {
  id: string;
  sc: string;
  lastName: string;
  firstName: string;
  /** as shown: "K" for kindergarten, otherwise the grade number */
  grade: string;
  parent: string;
  /** YYYY-MM-DD, or "" when Aeries has none */
  birthDate: string;
  /** formatted for reading, or "" */
  phone: string;
};

export type StudentSummaryResult =
  | { ok: true; student: StudentSummary }
  | { ok: false; reason: "denied" | "notfound" | "invalid" | "error" };

type Viewer = { admin?: boolean | null; schools?: readonly string[] | null } | null | undefined;

/**
 * Who may see a student record at a school: admins, and users assigned to that school.
 * The student page and the side panel both use this, so they cannot drift apart.
 */
export function userCanViewStudentAt(user: Viewer, sc: string | number): boolean {
  if (!user) return false;
  return Boolean(user.admin) || (user.schools ?? []).includes(String(sc));
}

/** School code (smallint) and permanent ID (int) as they arrive from a URL or a grid cell. */
export function parseStudentKey(sc: unknown, id: unknown): { sc: number; id: number } | null {
  const scText = String(sc ?? "").trim();
  const idText = String(id ?? "").trim();
  if (!/^\d{1,5}$/.test(scText) || !/^\d{1,10}$/.test(idText)) return null;
  const scNum = Number(scText);
  const idNum = Number(idText);
  if (scNum > 32767 || idNum > 2147483647 || idNum === 0) return null;
  return { sc: scNum, id: idNum };
}

export function studentHref(sc: string | number, id: string | number): string {
  return `/${encodeURIComponent(String(sc))}/student/${encodeURIComponent(String(id))}`;
}

export function formatGrade(gr: unknown): string {
  if (gr === null || gr === undefined || gr === "") return "";
  return Number(gr) === 0 ? "K" : String(gr);
}

/** (510) 555-0100 for a ten-digit number; anything else is shown as stored. */
export function formatPhone(tl: unknown): string {
  const text = String(tl ?? "").trim();
  const digits = text.replace(/\D/g, "");
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : text;
}

/** The calendar date Aeries stored. The driver returns datetimes in UTC, so read UTC parts. */
export function toIsoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const match = typeof value === "string" ? value.match(/^(\d{4}-\d{2}-\d{2})/) : null;
  return match ? match[1] : "";
}

/** 2012-03-09 -> 3/9/2012 */
export function formatIsoDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${Number(match[2])}/${Number(match[3])}/${match[1]}` : "";
}

/** A STU row (ID, SC, LN, FN, GR, PG, BD, TL) as plain strings for the browser. */
export function toStudentSummary(row: Record<string, unknown>): StudentSummary {
  const text = (value: unknown) => (value === null || value === undefined ? "" : String(value).trim());
  return {
    id: text(row.ID),
    sc: text(row.SC),
    lastName: text(row.LN),
    firstName: text(row.FN),
    grade: formatGrade(row.GR),
    parent: text(row.PG),
    birthDate: toIsoDate(row.BD),
    phone: formatPhone(row.TL),
  };
}
