import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyStudentPlaceholders,
  applyTeacherNumberPlaceholder,
  classKeysOf,
  myClassesCondition,
  myStudentsCondition,
  studentPlaceholdersAreValid,
  studentScopeFor,
  teacherNumbersOf,
} from "./studentScope";

const scope = { classes: [{ sc: 16, tn: 120 }, { sc: 3, tn: 7 }], caseloadIds: [5001, 5002] };

describe("classKeysOf", () => {
  it("keeps whole, positive school and teacher numbers, once each", () => {
    assert.deepEqual(
      classKeysOf([{ sc: 16, tn: 120 }, { sc: "16", tn: "120" }, { sc: 3, tn: 0 }, { sc: "x", tn: 4 }, { sc: 1.5, tn: 2 }, { sc: 99999, tn: 1 }]),
      [{ sc: 16, tn: 120 }]
    );
    assert.deepEqual(classKeysOf(null), []);
  });
});

describe("studentScopeFor", () => {
  it("is no limit for admins and school-level users", () => {
    assert.equal(studentScopeFor(null), null);
    assert.equal(studentScopeFor({ admin: true, dataScope: "classroom", classes: [{ sc: 1, tn: 2 }] }), null);
    assert.equal(studentScopeFor({ roles: ["PRINCIPAL"], dataScope: "school" }), null);
  });

  it("is the user's classes and caseload for a classroom-level user", () => {
    assert.deepEqual(
      studentScopeFor({ roles: ["TEACHER"], dataScope: "classroom", classes: [{ sc: 16, tn: 120 }], caseloadStudents: "5001, 5002" }),
      { classes: [{ sc: 16, tn: 120 }], caseloadIds: [5001, 5002] }
    );
    assert.deepEqual(studentScopeFor({ roles: ["TEACHER"], dataScope: "classroom" }), { classes: [], caseloadIds: [] });
  });
});

describe("conditions", () => {
  it("are always true with no limit", () => {
    assert.equal(myStudentsCondition("s.ID", null), "(1 = 1)");
    assert.equal(myClassesCondition("m.SC", "m.TN", null), "(1 = 1)");
  });

  it("are never true for a classroom-level user with no classes and no caseload", () => {
    const nothing = { classes: [], caseloadIds: [] };
    assert.equal(myStudentsCondition("s.ID", nothing), "(1 = 0)");
    assert.equal(myClassesCondition("m.SC", "m.TN", nothing), "(1 = 0)");
  });

  it("pair each school with its own teacher number", () => {
    assert.equal(myClassesCondition("m.SC", "m.TN", scope), "((m.SC = 16 and m.TN = 120) or (m.SC = 3 and m.TN = 7))");
  });

  it("cover elementary rosters, section rosters and the caseload", () => {
    const sql = myStudentsCondition("s.ID", scope);
    assert.match(sql, /s\.ID in \(select ms_st\.ID from STU ms_st where ms_st\.DEL = 0 and \(\(ms_st\.SC = 16 and ms_st\.CU = 120\) or \(ms_st\.SC = 3 and ms_st\.CU = 7\)\)\)/);
    assert.match(sql, /from SEC ms_se join MST ms_m on ms_m\.SC = ms_se\.SC and ms_m\.SE = ms_se\.SE/);
    assert.match(sql, /\(ms_m\.SC = 16 and ms_m\.TN = 120\) or \(ms_m\.SC = 3 and ms_m\.TN = 7\)/);
    assert.match(sql, /s\.ID in \(5001, 5002\)\)$/);
  });

  it("use only the caseload when there are no classes", () => {
    assert.equal(myStudentsCondition("s.ID", { classes: [], caseloadIds: [5001] }), "(s.ID in (5001))");
  });
});

describe("applyStudentPlaceholders", () => {
  it("leaves SQL without the placeholders alone", () => {
    const sql = "select * from STU where SC = @@asc";
    assert.equal(applyStudentPlaceholders(sql, scope), sql);
  });

  it("fills both forms, whatever the spacing or case", () => {
    const sql = "select * from STU s join MST m on 1 = 1 where @@MyStudents( s.ID ) and @@myclasses(m.SC , [m].[TN])";
    assert.equal(applyStudentPlaceholders(sql, null), "select * from STU s join MST m on 1 = 1 where (1 = 1) and (1 = 1)");
    const filled = applyStudentPlaceholders(sql, { classes: [{ sc: 16, tn: 120 }], caseloadIds: [] });
    assert.ok(filled.includes("(m.SC = 16 and [m].[TN] = 120)"));
    assert.ok(!filled.includes("@@"));
  });

  it("refuses a placeholder it cannot fill instead of running without the limit", () => {
    for (const bad of [
      "where @@mystudents",
      "where @@mystudents()",
      "where @@mystudents(s.ID + 1)",
      "where @@mystudents(1) or 1 = 1",
      "where @@mystudents(s.ID) or @@myclasses(m.SC)",
      "where @@myclasses(m.SC, (select 1))",
    ]) {
      assert.throws(() => applyStudentPlaceholders(bad, scope), /not written correctly/, bad);
      assert.equal(studentPlaceholdersAreValid(bad), false);
    }
    assert.equal(studentPlaceholdersAreValid("where @@mystudents(s.ID)"), true);
  });
});

describe("teacherNumbersOf", () => {
  it("keeps each valid teacher number once", () => {
    assert.deepEqual(teacherNumbersOf([{ sc: 16, tn: 120 }, { sc: 15, tn: 120 }, { sc: 3, tn: 7 }, { sc: 3, tn: 0 }]), [120, 7]);
    assert.deepEqual(teacherNumbersOf(null), []);
  });
});

describe("applyTeacherNumberPlaceholder", () => {
  const sql = "where stu.CU = @@tn or exists (select 1 from MST mst where mst.TN = @@tn) and @@tn = [tch].[TN] and t.TN in ( @@tn )";

  it("limits a teacher to their own numbers, in every accepted form", () => {
    assert.equal(
      applyTeacherNumberPlaceholder(sql, [120, 7]),
      "where stu.CU in (120, 7) or exists (select 1 from MST mst where mst.TN in (120, 7)) and [tch].[TN] in (120, 7) and t.TN in (120, 7)"
    );
  });

  it("matches nothing for a teacher with no classes", () => {
    assert.equal(applyTeacherNumberPlaceholder("where mst.TN = @@tn", []), "where mst.TN in (-1)");
  });

  it("is always true for admins and school-level users", () => {
    assert.equal(
      applyTeacherNumberPlaceholder(sql, null),
      "where (1 = 1) or exists (select 1 from MST mst where (1 = 1)) and (1 = 1) and (1 = 1)"
    );
  });

  it("refuses @@tn that is not compared with a plain column", () => {
    assert.throws(() => applyTeacherNumberPlaceholder("select @@tn as tn", null), /not written correctly/);
    assert.throws(() => applyTeacherNumberPlaceholder("where mst.TN + 0 = @@tn + 1", [5]), /not written correctly/);
    assert.equal(studentPlaceholdersAreValid("where mst.TN = @@tn"), true);
    assert.equal(studentPlaceholdersAreValid("select @@tn"), false);
  });

  it("leaves SQL without @@tn alone", () => {
    assert.equal(applyTeacherNumberPlaceholder("where tn = 5", [1]), "where tn = 5");
  });
});
