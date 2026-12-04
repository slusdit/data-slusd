import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { userCanRunQuery } from "./authorization";
import { navPagesFor, searchNavPages } from "./navPages";
import { categoryHref, countReportsByCategory, reportHref, searchReports } from "./reportSearch";

const cat = (label: string) => ({ label, value: label.toLowerCase() });
const REPORTS = [
  { id: "1", name: "Attendance by Grade", description: "Daily attendance rate for each grade level", category: cat("Attendance") },
  { id: "2", name: "Chronic Absence", description: "Students missing 10% or more of enrolled days", category: cat("Attendance") },
  { id: "3", name: "D and F Grades", description: "Students with a D or F in any course", category: cat("Grades") },
  { id: "4", name: "Grade Level Enrollment", description: null, category: cat("Enrollment") },
  { id: "5", name: "English Learner Roster", description: "EL students with attendance flags", category: null },
  { id: "6", name: "Enrollment", description: "Totals by school", category: cat("Enrollment") },
];
const names = (query: string, limit?: number) => searchReports(REPORTS, query, limit).map((r) => r.name);

describe("searchReports", () => {
  it("returns nothing for an empty query", () => {
    assert.deepEqual(names(""), []);
    assert.deepEqual(names("   "), []);
  });

  it("ranks an exact name first, then starts-with, word start, contains", () => {
    assert.deepEqual(names("enrollment"), ["Enrollment", "Grade Level Enrollment"]);
    assert.deepEqual(names("grade").slice(0, 3), ["Grade Level Enrollment", "Attendance by Grade", "D and F Grades"]);
  });

  it("matches the category and the description after names", () => {
    assert.deepEqual(names("attendance"), ["Attendance by Grade", "Chronic Absence", "English Learner Roster"]);
    assert.deepEqual(names("missing"), ["Chronic Absence"]);
  });

  it("matches several words in any order across name, category and description", () => {
    assert.deepEqual(names("absence chronic"), ["Chronic Absence"]);
    assert.deepEqual(names("roster attendance"), ["English Learner Roster"]);
    assert.deepEqual(names("roster zebra"), []);
  });

  it("ignores case, accents and extra spaces", () => {
    assert.deepEqual(names("  CHRONIC   absence "), ["Chronic Absence"]);
    assert.deepEqual(searchReports([{ id: "9", name: "Reclasificación" }], "reclasificacion").length, 1);
  });

  it("honours the limit", () => {
    assert.equal(names("e", 2).length, 2);
  });

  it("links to the report under its category, or uncategorized", () => {
    assert.equal(reportHref(REPORTS[0]), "/query/attendance/1");
    assert.equal(reportHref(REPORTS[4]), "/query/uncategorized/5");
    assert.equal(reportHref({ id: "7", name: "x", category: { label: "A/B", value: "a/b test" } }), "/query/a%2Fb%20test/7");
  });
});

describe("search only sees what the user may open", () => {
  // The catalogue filter (lib/reportCatalogue) keeps a report when userCanRunQuery says
  // so; search then runs over what is left.
  const query = "select * from STU where SC = @@asc";
  const restricted = { id: "r", name: "SPED Caseload", description: "IEP dates", query, publicQuery: false, roles: [{ role: "SPED" }], category: null };
  const open = { id: "o", name: "Staff Directory", description: "SPED and general staff", query, publicQuery: true, roles: [], category: null };
  const all = [restricted, open];
  const visibleTo = (user: { roles: string[]; admin?: boolean }) => all.filter((report) => userCanRunQuery(user, report));

  it("does not find a report that needs a role the user lacks", () => {
    const teacher = { roles: ["TEACHER"] };
    assert.deepEqual(searchReports(visibleTo(teacher), "sped").map((r) => r.name), ["Staff Directory"]);
    assert.deepEqual(searchReports(visibleTo(teacher), "caseload"), []);
    assert.deepEqual(searchReports(visibleTo(teacher), "iep"), []);
  });

  it("finds it for a user with the role, and for an admin", () => {
    assert.deepEqual(searchReports(visibleTo({ roles: ["SPED"] }), "caseload").map((r) => r.name), ["SPED Caseload"]);
    assert.deepEqual(searchReports(visibleTo({ roles: [], admin: true }), "caseload").map((r) => r.name), ["SPED Caseload"]);
  });
});

describe("navPagesFor", () => {
  const keys = (user: Parameters<typeof navPagesFor>[0]) => navPagesFor(user).map((p) => p.key);

  it("lists nothing when signed out", () => {
    assert.deepEqual(keys(null), []);
  });

  it("gives a user with no special roles only home and profile", () => {
    assert.deepEqual(keys({ roles: ["TEACHER"] }), ["home", "profile"]);
  });

  it("adds each page for the role its own gate checks", () => {
    assert.ok(keys({ roles: ["GRADEDISTRIBUTION"] }).includes("gradedistribution"));
    assert.ok(keys({ roles: ["INTERVENTIONS"] }).includes("interventions"));
    assert.ok(keys({ roles: ["ASSESSMENT"] }).includes("assessment"));
    assert.ok(keys({ roles: ["IEPUPLOAD"] }).includes("iep-upload"));
    assert.ok(keys({ roles: ["RFEPUPLOAD"] }).includes("rfep-upload"));
    assert.ok(!keys({ roles: ["RFEPUPLOAD"] }).includes("doc-upload"));
    assert.ok(keys({ roles: ["REGISTRAR"], pageRoles: { "doc-upload": ["REGISTRAR"] } }).includes("doc-upload"));
    assert.ok(keys({ roles: ["AIQUERY"] }).includes("ai-query"));
    assert.ok(keys({ roles: ["SITEADMIN"] }).includes("admin"));
    assert.deepEqual(keys({ roles: ["PRINCIPAL"] }), ["home", "gradedistribution", "admin", "profile"]);
  });

  it("does not list admin or AI pages for other roles", () => {
    const pages = keys({ roles: ["GRADEDISTRIBUTION", "SPED"] });
    assert.ok(!pages.includes("admin"));
    assert.ok(!pages.includes("ai-query"));
  });

  it("sends only plain data to the browser", () => {
    for (const page of navPagesFor({ roles: ["SUPERADMIN"] })) {
      assert.ok(Object.values(page).every((value) => typeof value !== "function"));
    }
  });

  it("searches titles, descriptions and keywords", () => {
    const pages = navPagesFor({ roles: ["SUPERADMIN"] });
    assert.deepEqual(searchNavPages(pages, "marks").map((p) => p.key), ["gradedistribution"]);
    assert.deepEqual(searchNavPages(pages, "upload").map((p) => p.key), ["doc-upload", "iep-upload", "rfep-upload"]);
    assert.equal(searchNavPages(pages, "").length, pages.length);
  });
});

describe("countReportsByCategory", () => {
  const cat = (value: string) => ({ label: value.toUpperCase(), value });
  const report = (id: string, category: string | null) => ({ id, name: id, category: category ? cat(category) : null });

  it("counts in the given order and leaves out empty categories", () => {
    const counts = countReportsByCategory(
      [report("1", "sped"), report("2", "attendance"), report("3", "sped")],
      [cat("attendance"), cat("grades"), cat("sped")]
    );
    assert.deepEqual(counts, [
      { label: "ATTENDANCE", value: "attendance", count: 1 },
      { label: "SPED", value: "sped", count: 2 },
    ]);
  });

  it("puts uncategorized and unlisted categories at the end", () => {
    const counts = countReportsByCategory([report("1", null), report("2", "el"), report("3", "sped")], [cat("sped")]);
    assert.deepEqual(counts.map((c) => [c.value, c.label, c.count]), [
      ["sped", "SPED", 1],
      ["uncategorized", "Uncategorized", 1],
      ["el", "EL", 1],
    ]);
    assert.equal(categoryHref("a b"), "/query/a%20b");
  });
});
