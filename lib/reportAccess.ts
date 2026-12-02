// Who can open a report, in words, for the admin page. The rule itself lives in
// lib/authorization-scope (userCanRunQuery); this only describes it, using the same
// queryRequiredRoles, so the admin grids never disagree with what is enforced.

import { queryRequiredRoles, type RunnableQuery } from "./authorization-scope";

export type ReportAccess =
  /** open to every signed-in user, and why */
  | { kind: "everyone"; reason: "public" | "no-roles" }
  /** users holding any of these roles (admins always can) */
  | { kind: "roles"; roles: string[] };

export function describeReportAccess(query: RunnableQuery): ReportAccess {
  if (query.publicQuery) return { kind: "everyone", reason: "public" };
  const roles = [...new Set(queryRequiredRoles(query))].sort();
  if (roles.length === 0) return { kind: "everyone", reason: "no-roles" };
  return { kind: "roles", roles };
}

/** One line of text for searching, sorting, filtering and exporting. */
export function reportAccessText(access: ReportAccess): string {
  if (access.kind === "roles") return access.roles.join(", ");
  return access.reason === "public" ? "Everyone (marked public)" : "Everyone (no roles set)";
}

/** A URL-safe category value from its label: "Attendance Reports" -> "attendance-reports". */
export function categoryValueFromLabel(label: string): string {
  return label
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** How many reports each category holds, keyed by category id ("" = no category). */
export function countByCategoryId(reports: ReadonlyArray<{ categoryId?: string | null }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const report of reports) {
    const key = report.categoryId ?? "";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}
