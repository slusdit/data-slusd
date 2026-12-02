"use server";

import { getSessionUser } from "@/lib/authGuard";
import { parseStudentKey, userCanViewStudentAt, type StudentSummaryResult } from "@/lib/studentSummary";
import { fetchStudentSummary } from "@/lib/studentSummaryQuery";
import { studentScopeFor } from "@/lib/studentScope";

/**
 * The student side panel's data. A server action is a public endpoint, so this checks
 * the session and the school itself: the same rule as the student page
 * (userCanViewStudentAt, then the viewer's own students for a classroom-level user), and
 * the same fields that page shows.
 */
export async function getStudentSummary(sc: string, id: string): Promise<StudentSummaryResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, reason: "denied" };
  const key = parseStudentKey(sc, id);
  if (!key) return { ok: false, reason: "invalid" };
  if (!userCanViewStudentAt(user, key.sc)) return { ok: false, reason: "denied" };

  try {
    const student = await fetchStudentSummary(key.sc, key.id, studentScopeFor(user));
    return student ? { ok: true, student } : { ok: false, reason: "notfound" };
  } catch (error) {
    console.error("Student summary failed:", error);
    return { ok: false, reason: "error" };
  }
}
