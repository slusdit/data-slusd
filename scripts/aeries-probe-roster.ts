/**
 * Check the "my students" limit (lib/studentScope.ts) against Aeries for one teacher:
 * how many active students the condition matches, with timing. Read-only, counts only.
 * Run with: npx tsx scripts/aeries-probe-roster.ts <dbYear> <sc> <tn> [caseloadId,caseloadId...]
 */
import "dotenv/config";
import { closeAllPools, getPoolForDatabase } from "../lib/aeries-pool";
import { getDatabaseName } from "../lib/schoolYear";
import { parseCaseloadIds } from "../lib/dataScope";
import { stripSqlComments, validateQueryWhitelist } from "../lib/sql-guard";
import { applyStudentPlaceholders, classKeysOf, type StudentScope } from "../lib/studentScope";

async function main() {
  const [year, sc, tn, caseload] = process.argv.slice(2);
  const classes = classKeysOf([{ sc: Number(sc), tn: Number(tn) }]);
  if (!year || classes.length === 0) throw new Error("usage: aeries-probe-roster.ts <dbYear> <sc> <tn> [caseloadIds]");
  const scope = { classes, caseloadIds: parseCaseloadIds(caseload) };
  const report = "select count(*) students, count(distinct s.SC) schools from STU s where s.DEL = 0 and s.TG = '' and @@mystudents(s.ID)";
  validateQueryWhitelist(report);
  const pool = await getPoolForDatabase(getDatabaseName(Number(year)));
  const cases: [string, StudentScope][] = [["teacher", scope], ["no classes or caseload", { classes: [], caseloadIds: [] }]];
  for (const [name, who] of cases) {
    const started = Date.now();
    const rows = (await pool.request().query(stripSqlComments(applyStudentPlaceholders(report, who)))).recordset ?? [];
    console.log(`${name}: ${JSON.stringify(rows[0])} in ${Date.now() - started} ms`);
  }
}

main()
  .catch((error) => {
    console.error(String(error).slice(0, 500));
    process.exitCode = 1;
  })
  .finally(() => closeAllPools());
