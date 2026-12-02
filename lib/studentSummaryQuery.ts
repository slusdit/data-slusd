import "server-only";

import mssql from "mssql";
import { runParameterizedQuery } from "./aeries";
import { parseStudentKey, toStudentSummary, type StudentSummary } from "./studentSummary";

/**
 * One active student's short record from Aeries, for the signed-in user's active year.
 * Callers decide access first (userCanViewStudentAt): this only reads.
 * Named columns, bound parameters: nothing from the URL reaches the SQL text.
 */
export async function fetchStudentSummary(sc: unknown, id: unknown): Promise<StudentSummary | null> {
  const key = parseStudentKey(sc, id);
  if (!key) return null;
  const rows = await runParameterizedQuery(
    `select ID, SC, LN, FN, GR, PG, BD, TL from stu where sc = @sc and id = @id and del = 0 and tg = ''`,
    {
      sc: { type: mssql.SmallInt, value: key.sc },
      id: { type: mssql.Int, value: key.id },
    }
  );
  return rows?.[0] ? toStudentSummary(rows[0]) : null;
}
