/**
 * Run one read-only SELECT against an Aeries year database and print the rows with timing.
 * For checking a query while developing; refuses anything that is not a single SELECT/WITH.
 * Run with: npx tsx scripts/aeries-probe.ts <dbYear> <file.sql> [maxRows]
 */
import "dotenv/config";
import fs from "node:fs";
import { closeAllPools, getPoolForDatabase } from "../lib/aeries-pool";
import { getDatabaseName } from "../lib/schoolYear";
import { stripSqlComments, validateQueryWhitelist } from "../lib/sql-guard";

async function main() {
  const [year, file, max = "40"] = process.argv.slice(2);
  if (!year || !file) throw new Error("usage: aeries-probe.ts <dbYear> <file.sql> [maxRows]");
  const query = fs.readFileSync(file, "utf8");
  validateQueryWhitelist(query);
  if (!/^\s*(select|with)\b/i.test(stripSqlComments(query))) throw new Error("only SELECT / WITH");
  const pool = await getPoolForDatabase(getDatabaseName(Number(year)));
  const started = Date.now();
  const result = await pool.request().query(stripSqlComments(query));
  const rows = result.recordset ?? [];
  console.log(`${rows.length} rows in ${Date.now() - started} ms`);
  for (const row of rows.slice(0, Number(max))) console.log(JSON.stringify(row));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => closeAllPools());
