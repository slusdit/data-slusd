import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatCaseloadIds,
  parseCaseloadIds,
  reportLimits,
  reportScopeAllows,
  reportScopeKind,
  resolveUserDataScope,
  userIsClassroomScoped,
} from "./dataScope";
import { userCanAccessAI, userCanRunQuery } from "./authorization";

const admin = { admin: true };
const principal = { roles: ["PRINCIPAL"], dataScope: "school" };
const teacher = { roles: ["TEACHER"], dataScope: "classroom" };

const BY_SCHOOL = "select * from STU s where s.SC = @@asc";
const BY_STUDENT = "select * from STU s where @@mystudents(s.ID)";
const BOTH = "select * from STU s where s.SC = @@asc and @@mystudents(s.ID)";
const UNLIMITED = "select * from STU s";

describe("resolveUserDataScope", () => {
  it("is school-level when no role states a scope", () => {
    assert.equal(resolveUserDataScope([]), "school");
    assert.equal(resolveUserDataScope(["inherit", null, undefined, "nonsense"]), "school");
  });

  it("takes the widest stated scope, ignoring roles that state nothing", () => {
    assert.equal(resolveUserDataScope(["classroom"]), "classroom");
    assert.equal(resolveUserDataScope(["classroom", "inherit"]), "classroom");
    assert.equal(resolveUserDataScope(["classroom", "school"]), "school");
  });
});

describe("userIsClassroomScoped", () => {
  it("is never true for an admin or a signed-out user", () => {
    assert.equal(userIsClassroomScoped(null), false);
    assert.equal(userIsClassroomScoped({ admin: true, dataScope: "classroom" }), false);
    assert.equal(userIsClassroomScoped({ roles: ["SUPERADMIN"], dataScope: "classroom" }), false);
    assert.equal(userIsClassroomScoped(teacher), true);
    assert.equal(userIsClassroomScoped(principal), false);
    assert.equal(userIsClassroomScoped({ roles: ["STAFF"] }), false);
  });
});

describe("reportLimits", () => {
  it("reads the placeholders", () => {
    assert.deepEqual(reportLimits(BY_SCHOOL), { school: true, students: false });
    assert.deepEqual(reportLimits("where sc in (@@sc) or sc = @@psc"), { school: true, students: false });
    assert.deepEqual(reportLimits("where stu.SC = @@sc and mst.TN = @@tn"), { school: true, students: true });
    assert.deepEqual(reportLimits("where tn = @@tnx"), { school: false, students: false });
    assert.deepEqual(reportLimits(BY_STUDENT), { school: false, students: true });
    assert.deepEqual(reportLimits("where @@myclasses (m.SC, m.TN)"), { school: false, students: true });
    assert.deepEqual(reportLimits(UNLIMITED), { school: false, students: false });
    assert.deepEqual(reportLimits(null), { school: false, students: false });
    // a name that only starts like a placeholder does not count
    assert.deepEqual(reportLimits("select @@ascending, @@mystudents"), { school: false, students: false });
  });
});

describe("reportScopeAllows", () => {
  it("lets an admin run anything", () => {
    assert.equal(reportScopeAllows(admin, { query: UNLIMITED }), true);
    assert.equal(reportScopeAllows(admin, {}), true);
  });

  it("needs a school limit for a school-level user", () => {
    assert.equal(reportScopeAllows(principal, { query: BY_SCHOOL }), true);
    assert.equal(reportScopeAllows(principal, { query: BOTH }), true);
    // the student placeholder becomes "1 = 1" for them, so it is no limit
    assert.equal(reportScopeAllows(principal, { query: BY_STUDENT }), false);
    assert.equal(reportScopeAllows(principal, { query: UNLIMITED }), false);
    assert.equal(reportScopeAllows({ roles: ["STAFF"] }, { query: BY_SCHOOL }), true);
  });

  it("needs a student limit for a classroom-level user", () => {
    assert.equal(reportScopeAllows(teacher, { query: BY_STUDENT }), true);
    assert.equal(reportScopeAllows(teacher, { query: BOTH }), true);
    assert.equal(reportScopeAllows(teacher, { query: BY_SCHOOL }), false);
    assert.equal(reportScopeAllows(teacher, { query: UNLIMITED }), false);
  });

  it("allows a report marked district-wide, and refuses one with no SQL", () => {
    assert.equal(reportScopeAllows(principal, { query: UNLIMITED, districtWide: true }), true);
    assert.equal(reportScopeAllows(teacher, { query: UNLIMITED, districtWide: true }), true);
    assert.equal(reportScopeAllows(principal, {}), false);
    assert.equal(reportScopeAllows(null, { query: BY_SCHOOL }), false);
    assert.equal(reportScopeAllows(principal, null), false);
  });
});

describe("userCanRunQuery with scope", () => {
  const open = { publicQuery: true };
  it("refuses a public report that is not limited", () => {
    assert.equal(userCanRunQuery(principal, { ...open, query: UNLIMITED }), false);
    assert.equal(userCanRunQuery(principal, { ...open, query: BY_SCHOOL }), true);
    assert.equal(userCanRunQuery(admin, { ...open, query: UNLIMITED }), true);
  });

  it("still needs the role when the scope is fine", () => {
    const report = { roles: [{ role: "PRINCIPAL" }], query: BOTH };
    assert.equal(userCanRunQuery(principal, report), true);
    assert.equal(userCanRunQuery(teacher, report), false);
    assert.equal(userCanRunQuery(teacher, { roles: [{ role: "TEACHER" }], query: BOTH }), true);
    assert.equal(userCanRunQuery(teacher, { roles: [{ role: "TEACHER" }], query: BY_SCHOOL }), false);
  });

  it("keeps a classroom-level user out of the query builders", () => {
    assert.equal(userCanAccessAI({ roles: ["AIQUERY"], dataScope: "school" }), true);
    assert.equal(userCanAccessAI({ roles: ["AIQUERY", "TEACHER"], dataScope: "classroom" }), false);
  });
});

describe("reportScopeKind", () => {
  it("names what limits a report", () => {
    assert.equal(reportScopeKind({ query: BY_SCHOOL }), "school");
    assert.equal(reportScopeKind({ query: BY_STUDENT }), "students");
    assert.equal(reportScopeKind({ query: BOTH }), "school-and-students");
    assert.equal(reportScopeKind({ query: UNLIMITED }), "none");
    assert.equal(reportScopeKind({ query: BY_SCHOOL, districtWide: true }), "district");
  });
});

describe("caseload ids", () => {
  it("keeps positive whole numbers, once each", () => {
    assert.deepEqual(parseCaseloadIds("1001, 1002\n1003;1001  abc -5 0 12.5 1e3"), [1001, 1002, 1003]);
    assert.deepEqual(parseCaseloadIds("1 or 1=1; drop"), [1]);
    assert.deepEqual(parseCaseloadIds(null), []);
    assert.deepEqual(parseCaseloadIds("99999999999"), []);
  });

  it("stores a clean list or nothing", () => {
    assert.equal(formatCaseloadIds(" 7,8 ,x"), "7, 8");
    assert.equal(formatCaseloadIds("none"), null);
  });
});
