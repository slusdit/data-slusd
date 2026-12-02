import "server-only";

import mssql from "mssql";
import { runParameterizedQuery } from "./aeries";
import { parseStudentKey, toStudentSummary, type StudentSummary } from "./studentSummary";
import { myStudentsCondition, type StudentScope } from "./studentScope";

/**
 * One active student's short record from Aeries, for the signed-in user's active year.
 * Callers decide school access first (userCanViewStudentAt) and pass the viewer's student
 * scope (studentScopeFor): for a classroom-level user a student who is not one of theirs
 * is simply not found.
 * Named columns, bound parameters: nothing from the URL reaches the SQL text.
 */
export async function fetchStudentSummary(
  sc: unknown,
  id: unknown,
  scope: StudentScope | null
): Promise<StudentSummary | null> {
  const key = parseStudentKey(sc, id);
  if (!key) return null;
  const rows = await runParameterizedQuery(
    `select stu.ID, stu.SC, stu.LN, stu.FN, stu.GR, stu.PG, stu.BD, stu.TL from stu where stu.sc = @sc and stu.id = @id and stu.del = 0 and stu.tg = '' and ${myStudentsCondition("stu.ID", scope)}`,
    {
      sc: { type: mssql.SmallInt, value: key.sc },
      id: { type: mssql.Int, value: key.id },
    }
  );
  return rows?.[0] ? toStudentSummary(rows[0]) : null;
}
