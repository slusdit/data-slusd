/**
 * Print saved reports whose name, description or SQL matches a pattern (read-only).
 * Run with: npx tsx scripts/find-queries.ts "chronic|attendance" [maxSqlChars]
 */
import prisma from "../lib/db";

async function main() {
  const pattern = new RegExp(process.argv[2] ?? ".", "i");
  const max = Number(process.argv[3] ?? 1500);
  const queries = await prisma.query.findMany({
    select: { name: true, description: true, query: true, category: { select: { label: true } } },
    orderBy: { name: "asc" },
  });
  const hits = queries.filter((q) => pattern.test(q.name) || pattern.test(q.description) || pattern.test(q.query));
  console.log(`${hits.length} of ${queries.length} reports match ${pattern}\n`);
  for (const q of hits) {
    console.log("=".repeat(80));
    console.log(`${q.name}  [${q.category?.label ?? "no category"}]`);
    console.log(q.description);
    console.log(q.query.slice(0, max) + (q.query.length > max ? "\n..." : ""));
    console.log("");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
