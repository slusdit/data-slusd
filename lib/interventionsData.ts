import "server-only";

import { runQueryWithMeta } from "./aeries";
import { buildInterventionRows, type InterventionRow } from "./interventions";
import {
  DISCIPLINE_SQL,
  GRADES_SQL,
  GRADE_WINDOWS_SQL,
  INTERVENTIONS_SQL,
  STUDENTS_SQL,
  TERMS_SQL,
} from "./interventionsSql";

export type InterventionsResult =
  | { ok: true; rows: InterventionRow[]; students: number; truncated: boolean }
  | { ok: false };

/**
 * The Interventions page's rows for the signed-in user. Each query is limited by the
 * session inside runQueryWithMeta (school picker, and own students for a classroom-level
 * user); the page's role gate is in app/interventions/layout.tsx.
 */
export async function loadInterventions(): Promise<InterventionsResult> {
  try {
    const [students, terms, gradeWindows, grades, discipline, interventions] = await Promise.all(
      [STUDENTS_SQL, TERMS_SQL, GRADE_WINDOWS_SQL, GRADES_SQL, DISCIPLINE_SQL, INTERVENTIONS_SQL].map((sql) => runQueryWithMeta(sql))
    );
    const rows = buildInterventionRows({
      students: students.rows,
      terms: terms.rows,
      gradeWindows: gradeWindows.rows,
      grades: grades.rows,
      discipline: discipline.rows,
      interventions: interventions.rows,
    });
    return {
      ok: true,
      rows,
      students: new Set(rows.map((row) => row.id)).size,
      truncated: [students, grades, discipline, interventions].some((result) => result.truncated),
    };
  } catch (error) {
    console.error("Loading interventions failed:", error);
    return { ok: false };
  }
}
