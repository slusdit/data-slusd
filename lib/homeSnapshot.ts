import "server-only";

import { cache } from "react";
import { Prisma } from "@prisma/client";
import type { SessionUser } from "@/auth";
import prisma from "./db";
import { runQuery } from "./aeries";
import { resolveSchoolScope } from "./authorization";
import { snapshotMetricsFor, type SnapshotMetricId } from "./homePrefs";
import { ATTENDANCE_SQL, ENROLLMENT_SQL } from "./snapshotSql";
import {
  gradeSchoolYear,
  latestGradeTerm,
  readAttendanceTotals,
  summarizeAttendance,
  summarizeChronic,
  summarizeDfGrades,
  summarizeEnrollment,
  type AttendanceTotals,
  type SnapshotCardData,
} from "./snapshotMetrics";

// The numbers on the home page's snapshot cards.
//
// Scope: the Aeries queries (lib/snapshotSql) use the @@asc placeholder, which lib/aeries
// fills from the session (the school picker, limited to the user's own schools), and run
// against the user's selected year. Results are cached there for five minutes per school
// set and year. Nothing here takes a school or year from the caller.

// Attendance rate and chronic absence come from the same query; run it once per request.
const loadAttendanceTotals = cache(async (): Promise<AttendanceTotals> => {
  const rows = await runQuery(ATTENDANCE_SQL);
  return readAttendanceTotals(rows[0]);
});

async function loadDfGrades(user: SessionUser): Promise<SnapshotCardData> {
  const scope = resolveSchoolScope(user);
  if (scope !== null && scope.length === 0) return summarizeDfGrades(null, 0, 0);
  const schoolYear = gradeSchoolYear(user.activeDbYear);
  const schools = scope === null ? undefined : scope.map(Number).filter(Number.isInteger);
  const where = { schoolYear, ...(schools ? { sc: { in: schools } } : {}) };

  const terms = await prisma.gradeDistribution.groupBy({ by: ["term"], where });
  const term = latestGradeTerm(terms.map((row) => row.term));
  if (!term) return summarizeDfGrades(null, 0, 0);

  const schoolFilter = schools ? Prisma.sql`and sc in (${Prisma.join(schools)})` : Prisma.empty;
  const rows = await prisma.$queryRaw<{ graded: bigint; withDf: bigint }[]>`
    select count(distinct studentId) as graded,
           count(distinct case when mark like 'D%' or mark like 'F%' then studentId end) as withDf
    from GradeDistribution
    where schoolYear = ${schoolYear} and term = ${term} ${schoolFilter}`;
  return summarizeDfGrades(term, rows[0]?.graded ?? 0, rows[0]?.withDf ?? 0);
}

/**
 * One snapshot card's data for the signed-in user. A card the user's roles do not
 * allow is refused here, whatever the saved preferences say; a failed query becomes
 * an "error" card so one slow or broken number never takes the home page down.
 */
export async function loadSnapshotCard(user: SessionUser, id: SnapshotMetricId): Promise<SnapshotCardData> {
  if (!snapshotMetricsFor(user).includes(id)) return { status: "error", id };
  try {
    switch (id) {
      case "enrollment":
        return summarizeEnrollment(await runQuery(ENROLLMENT_SQL));
      case "attendance":
        return summarizeAttendance(await loadAttendanceTotals());
      case "chronic":
        return summarizeChronic(await loadAttendanceTotals());
      case "dfGrades":
        return await loadDfGrades(user);
    }
  } catch (error) {
    console.error(`Snapshot card ${id} failed:`, error);
    return { status: "error", id };
  }
}
