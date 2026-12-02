/**
 * Run the Interventions page queries for given school codes and print totals with timing
 * (read-only; counts only, no student names). The app fills @@asc and @@mystudents from
 * the session; here the school codes come from the command line and there is no student
 * limit.
 * Run with: npx tsx scripts/aeries-probe-interventions.ts <dbYear> <sc>[,<sc>...]
 */
import "dotenv/config";
import { closeAllPools, getPoolForDatabase } from "../lib/aeries-pool";
import { getDatabaseName } from "../lib/schoolYear";
import { stripSqlComments, validateQueryWhitelist, validateSchoolCodes } from "../lib/sql-guard";
import { applyStudentPlaceholders } from "../lib/studentScope";
import { buildInterventionRows } from "../lib/interventions";
import { DISCIPLINE_SQL, GRADES_SQL, GRADE_WINDOWS_SQL, INTERVENTIONS_SQL, STUDENTS_SQL, TERMS_SQL } from "../lib/interventionsSql";

async function main() {
  const [year, schools] = process.argv.slice(2);
  const codes = validateSchoolCodes((schools ?? "").split(","));
  if (!year || codes.length === 0) throw new Error("usage: aeries-probe-interventions.ts <dbYear> <sc>[,<sc>...]");
  const list = codes.map((code) => `'${code}'`).join(", ");
  const scoped = (sql: string) => applyStudentPlaceholders(sql.split("= @@asc").join(`in (${list})`), null);
  const pool = await getPoolForDatabase(getDatabaseName(Number(year)));
  const run = async (name: string, sql: string) => {
    validateQueryWhitelist(sql);
    const started = Date.now();
    const rows = (await pool.request().query(stripSqlComments(scoped(sql)))).recordset ?? [];
    console.log(`${name}: ${rows.length} rows in ${Date.now() - started} ms`);
    return rows as Record<string, unknown>[];
  };
  const sources = {
    students: await run("students", STUDENTS_SQL),
    terms: await run("terms", TERMS_SQL),
    gradeWindows: await run("grade windows", GRADE_WINDOWS_SQL),
    grades: await run("grades", GRADES_SQL),
    discipline: await run("discipline", DISCIPLINE_SQL),
    interventions: await run("interventions", INTERVENTIONS_SQL),
  };
  const rows = buildInterventionRows(sources);
  const sum = (pick: (row: (typeof rows)[number]) => number) => rows.reduce((total, row) => total + pick(row), 0);
  const count = (pick: (row: (typeof rows)[number]) => boolean) => rows.filter(pick).length;
  const terms: Record<string, number> = {};
  for (const row of rows) terms[row.quarter] = (terms[row.quarter] ?? 0) + 1;
  console.log(
    JSON.stringify({
      rows: rows.length,
      students: new Set(rows.map((row) => row.id)).size,
      byTerm: terms,
      progressFs: sum((row) => row.progressReportFs ?? 0),
      finalFs: sum((row) => row.finalGradeFs ?? 0),
      referrals: sum((row) => row.referrals),
      suspensionDays: sum((row) => row.suspensionDays),
      withAcademic: count((row) => row.academicInterventionLevel > 0),
      withBehavioral: count((row) => row.behavioralInterventionLevel > 0),
      withAttendance: count((row) => row.attendanceInterventionLevel > 0),
      cost: count((row) => row.costReferralSubmitted),
      sped: count((row) => row.isSped),
      el: count((row) => row.isEL),
      withElaStar: count((row) => row.elaStarBand !== ""),
      withMathStar: count((row) => row.mathStarBand !== ""),
    })
  );
}

main()
  .catch((error) => {
    console.error(String(error).slice(0, 600));
    process.exitCode = 1;
  })
  .finally(() => closeAllPools());
