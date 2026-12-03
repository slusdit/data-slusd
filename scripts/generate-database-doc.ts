/**
 * Generates docs/DATABASE.md from prisma/schema.prisma: one section per model and enum,
 * with the schema's own comments as the descriptions. No database connection needed.
 *
 * Run whenever the schema changes:
 *   npm run generate:database-doc
 *
 * To improve a description, edit the comment in prisma/schema.prisma (a `//` block right
 * above a model or field, or a trailing `// ...` on the field's line), then regenerate.
 * GROUPS below decides the order and headings; a model missing from it lands in "Other".
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = path.join(root, "prisma/schema.prisma");
const outPath = path.join(root, "docs/DATABASE.md");

/** Headings, and the models under each, in the order the doc lists them. */
const GROUPS: Array<{ title: string; blurb: string; models: string[] }> = [
  {
    title: "Users and access",
    blurb:
      "Who can sign in and what they may see. Schools and classes are refreshed from Aeries at every sign-in " +
      "(`lib/signinSync.ts`); the `added*` / `blocked*` fields on `User` are an admin's manual overrides on top.",
    models: ["User", "Role", "UserRole", "SchoolInfo", "UserSchool", "Class", "UserClass"],
  },
  {
    title: "Auth.js",
    blurb: "Managed by the NextAuth Prisma adapter. Sessions are database sessions, looked up on every request.",
    models: ["Account", "Session", "VerificationToken", "Authenticator"],
  },
  {
    title: "Reports",
    blurb:
      "Saved SQL reports and their categories. The SQL runs against Aeries, not MySQL; see `lib/aeries.ts` for the " +
      "`@@sc` / `@@asc` / `@@psc` / `@@mystudents(...)` / `@@myclasses(...)` placeholders.",
    models: ["Query", "QueryCategory", "Chart", "ReportView"],
  },
  {
    title: "User preferences",
    blurb: "Each user's own choices. Saving is refused while an admin is emulating someone.",
    models: ["UserPreference"],
  },
  {
    title: "Grade distribution",
    blurb: "",
    models: ["GradeDistribution"],
  },
  {
    title: "Admin, settings and audit",
    blurb: "",
    models: ["AppSetting", "AdminAuditLog", "EmulationLog"],
  },
  {
    title: "AI query (legacy fragment engine)",
    blurb:
      "Data for the retired fragment-composition AI query. `/api/ai-query/generate` now returns 410; the live " +
      "AI query writes T-SQL against the Aeries `llm_*` views instead (`lib/ai-query/`, `docs/llm-views-schema.md`). " +
      "The tables and the admin Fragments grid remain until a cleanup removes them.",
    models: ["AIFragment", "AIFragmentCategory", "AICteQuery", "AeriesColumnMeta"],
  },
];

type Field = {
  name: string;
  type: string;
  optional: boolean;
  list: boolean;
  attrs: string;
  note: string;
};
type Block = {
  kind: "model" | "enum";
  name: string;
  description: string;
  fields: Field[];
  values: string[];
  blockAttrs: Array<{ attr: string; note: string }>;
};

/** Split a line into its code and a trailing `// comment`, ignoring `//` inside quotes. */
function splitComment(line: string): [string, string] {
  let inString = false;
  for (let i = 0; i < line.length - 1; i++) {
    if (line[i] === '"') inString = !inString;
    if (!inString && line[i] === "/" && line[i + 1] === "/") {
      return [line.slice(0, i).trim(), line.slice(i + 2).trim()];
    }
  }
  return [line.trim(), ""];
}

/** Join comment parts, adding a full stop where one part ends without punctuation. */
function joinSentences(parts: string[]): string {
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i, all) => (i < all.length - 1 && !/[.!?:;)]$/.test(p) ? `${p}.` : p))
    .join(" ");
}

function parse(schema: string): Block[] {
  const blocks: Block[] = [];
  let pending: string[] = [];
  let current: Block | null = null;
  let fieldComment: string[] = [];

  for (const raw of schema.split(/\r?\n/)) {
    const line = raw.trim();

    if (!current) {
      if (line === "") {
        pending = [];
        continue;
      }
      if (line.startsWith("//")) {
        pending.push(line.replace(/^\/\/\/?\s?/, ""));
        continue;
      }
      const open = /^(model|enum)\s+(\w+)\s*\{/.exec(line);
      if (open) {
        current = {
          kind: open[1] as Block["kind"],
          name: open[2],
          description: pending.join(" ").trim(),
          fields: [],
          values: [],
          blockAttrs: [],
        };
      }
      pending = [];
      continue;
    }

    if (line === "}") {
      blocks.push(current);
      current = null;
      fieldComment = [];
      continue;
    }
    if (line === "") {
      fieldComment = [];
      continue;
    }
    if (line.startsWith("//")) {
      fieldComment.push(line.replace(/^\/\/\/?\s?/, ""));
      continue;
    }

    const [code, trailing] = splitComment(line);
    const note = joinSentences([fieldComment.join(" "), trailing]);
    fieldComment = [];

    if (code.startsWith("@@")) {
      current.blockAttrs.push({ attr: code, note });
      continue;
    }
    if (current.kind === "enum") {
      current.values.push(code);
      continue;
    }
    const match = /^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/.exec(code);
    if (!match) continue;
    current.fields.push({
      name: match[1],
      type: match[2],
      list: Boolean(match[3]),
      optional: Boolean(match[4]),
      attrs: match[5].trim(),
      note,
    });
  }
  return blocks;
}

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const code = (text: string) => (text ? `\`${text.replace(/`/g, "'")}\`` : "");

/** `@db.Text` style native types read better next to the type than among the attributes. */
function columnType(field: Field): string {
  const native = /@db\.(\w+(?:\([^)]*\))?)/.exec(field.attrs);
  return native ? `${field.type} (${native[1]})` : field.type;
}

function columnAttrs(field: Field): string {
  return field.attrs
    .replace(/@db\.\w+(?:\([^)]*\))?/, "")
    .trim()
    .split(/\s+(?=@)/)
    .filter(Boolean)
    .map(code)
    .join(" ");
}

function relationSummary(field: Field): string {
  const target = field.list ? `many ${field.type}` : field.optional ? `optional ${field.type}` : field.type;
  const fields = /fields:\s*\[([^\]]+)\]/.exec(field.attrs)?.[1];
  const refs = /references:\s*\[([^\]]+)\]/.exec(field.attrs)?.[1];
  const onDelete = /onDelete:\s*(\w+)/.exec(field.attrs)?.[1];
  const parts = [target];
  if (fields && refs) parts.push(`via ${code(fields)} → ${code(refs)}`);
  if (onDelete) parts.push(`on delete ${onDelete}`);
  return parts.join(", ");
}

function renderBlock(block: Block, modelNames: Set<string>, enumNames: Set<string>): string {
  const out: string[] = [`### ${block.name}`, ""];
  if (block.description) out.push(block.description, "");

  if (block.kind === "enum") {
    out.push(`Values: ${block.values.map(code).join(", ")}`, "");
    return out.join("\n");
  }

  const columns = block.fields.filter((f) => !modelNames.has(f.type));
  const relations = block.fields.filter((f) => modelNames.has(f.type));

  out.push("| Column | Type | Null | Attributes | Notes |", "|---|---|---|---|---|");
  for (const f of columns) {
    const type = enumNames.has(f.type) ? `[${columnType(f)}](#${f.type.toLowerCase()})` : columnType(f);
    out.push(
      `| ${code(f.name)} | ${cell(type)}${f.list ? "[]" : ""} | ${f.optional ? "yes" : ""} | ${cell(columnAttrs(f))} | ${cell(f.note)} |`,
    );
  }
  out.push("");

  if (relations.length) {
    out.push("Relations:", "");
    for (const f of relations) {
      out.push(`- ${code(f.name)}: ${relationSummary(f)}${f.note ? `. ${f.note}` : ""}`);
    }
    out.push("");
  }

  if (block.blockAttrs.length) {
    out.push("Keys and indexes:", "");
    for (const { attr, note } of block.blockAttrs) out.push(`- ${code(attr)}${note ? `: ${note}` : ""}`);
    out.push("");
  }
  return out.join("\n");
}

const INTRO = `# App database (MySQL)

> Generated from \`prisma/schema.prisma\` by \`npm run generate:database-doc\`. Do not edit by hand:
> change the schema's comments and regenerate.

This is the application's own database: users, roles, saved reports, preferences, settings and
audit logs. Student and school data is not here. It is read live from the Aeries SQL Server
database (\`lib/aeries.ts\`; its tables are mapped in [aeries-schema/](aeries-schema/README.md)).
The one exception is \`GradeDistribution\`, a copy of student marks made by the grade sync.

## Connecting

- **Prisma 7** with the \`prisma-client-js\` generator and the MariaDB driver adapter
  (\`@prisma/adapter-mariadb\`, set up in \`lib/db.ts\`). The CLI's connection URL comes from
  \`DATABASE_URL\` through \`prisma.config.ts\`, not from the schema.
- **MySQL 8 restarts**: the MariaDB driver will not fetch the server's RSA key for
  \`caching_sha2_password\`, so the first connection after a MySQL restart fails unless
  \`DATABASE_RSA_PUBLIC_KEY_PATH\` points at a copy of it (\`mysql-rsa-public-key.pem\`). See \`lib/db.ts\`.

## Changing the schema

1. Edit \`prisma/schema.prisma\`.
2. \`npx prisma generate\`, so the client and types match. Skipping this after a pull fails the type
   check, and at runtime breaks sign-in with "Unknown field" errors.
3. \`npx prisma db push\` against the dev database. In production this runs in the deploy window
   (see the top-level README).
4. Changes \`db push\` cannot make safely (data moves, renames) go in \`prisma/manual-migrations/\`
   as a dated SQL file. \`npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script\`
   shows what still differs between a database and the schema.
5. \`npm run generate:database-doc\` to refresh this page.

Comma-separated text columns (\`User.addedSchools\`, \`User.caseloadStudents\`, \`Query.hiddenCols\`, ...)
are parsed and normalized in \`lib/\`; edit them through the admin UI rather than by hand.
`;

function main() {
  const schema = fs.readFileSync(schemaPath, "utf8");
  const blocks = parse(schema);
  const modelNames = new Set(blocks.filter((b) => b.kind === "model").map((b) => b.name));
  const enumNames = new Set(blocks.filter((b) => b.kind === "enum").map((b) => b.name));
  const byName = new Map(blocks.map((b) => [b.name, b]));

  const placed = new Set<string>();
  const sections: string[] = [];
  const contents: string[] = [];

  const groups = [...GROUPS];
  const other = [...modelNames].filter((name) => !GROUPS.some((g) => g.models.includes(name)));
  if (other.length) groups.push({ title: "Other", blurb: "", models: other });

  for (const group of groups) {
    const present = group.models.filter((name) => byName.has(name));
    if (!present.length) continue;
    sections.push(`## ${group.title}`, "");
    if (group.blurb) sections.push(group.blurb, "");
    contents.push(`- **${group.title}**: ${present.map((n) => `[${n}](#${n.toLowerCase()})`).join(", ")}`);
    for (const name of present) {
      sections.push(renderBlock(byName.get(name)!, modelNames, enumNames));
      placed.add(name);
    }
  }

  const enums = blocks.filter((b) => b.kind === "enum");
  if (enums.length) {
    sections.push("## Enums", "");
    contents.push(`- **Enums**: ${enums.map((e) => `[${e.name}](#${e.name.toLowerCase()})`).join(", ")}`);
    for (const e of enums) sections.push(renderBlock(e, modelNames, enumNames));
  }

  const doc = [
    INTRO,
    `## Tables (${modelNames.size})`,
    "",
    ...contents,
    "",
    ...sections,
  ].join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";

  fs.writeFileSync(outPath, doc);
  console.log(`Wrote ${path.relative(root, outPath)}: ${modelNames.size} models, ${enums.length} enums`);
}

main();
