/**
 * Run the home page snapshot queries for given school codes and print totals with timing
 * (read-only; school-level counts only). The app fills @@asc from the session; here the
 * codes come from the command line.
 * Run with: npx tsx scripts/aeries-probe-snapshot.ts <dbYear> <sc>[,<sc>...]
 */
import "dotenv/config";
import { closeAllPools, getPoolForDatabase } from "../lib/aeries-pool";
import { getDatabaseName } from "../lib/schoolYear";
import { stripSqlComments, validateQueryWhitelist, validateSchoolCodes } from "../lib/sql-guard";
import { ATTENDANCE_SQL, ENROLLMENT_SQL } from "../lib/snapshotSql";
import { readAttendanceTotals, summarizeAttendance, summarizeChronic, summarizeEnrollment } from "../lib/snapshotMetrics";

async function main() {
  const [year, schools] = process.argv.slice(2);
  const codes = validateSchoolCodes((schools ?? "").split(","));
  if (!year || codes.length === 0) throw new Error("usage: aeries-probe-snapshot.ts <dbYear> <sc>[,<sc>...]");
  const list = codes.map((code) => `'${code}'`).join(", ");
  const scoped = (sql: string) => sql.split("= @@asc").join(`in (${list})`);
  const pool = await getPoolForDatabase(getDatabaseName(Number(year)));
  for (const [name, sql] of [
    ["enrollment", ENROLLMENT_SQL],
    ["attendance", ATTENDANCE_SQL],
  ] as const) {
    validateQueryWhitelist(sql);
    const started = Date.now();
    const rows = (await pool.request().query(stripSqlComments(scoped(sql)))).recordset ?? [];
    console.log(`${name}: ${rows.length} rows in ${Date.now() - started} ms`);
    if (name === "enrollment") {
      console.log(JSON.stringify(summarizeEnrollment(rows)));
    } else {
      const totals = readAttendanceTotals(rows[0]);
      console.log(JSON.stringify(totals));
      console.log(JSON.stringify(summarizeAttendance(totals)));
      console.log(JSON.stringify(summarizeChronic(totals)));
    }
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => closeAllPools());
