import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { categoryValueFromLabel, countByCategoryId, describeReportAccess, reportAccessText } from "./reportAccess";

describe("describeReportAccess", () => {
  it("is everyone for a public report, whatever roles it has", () => {
    const access = describeReportAccess({ publicQuery: true, roles: [{ role: "TEACHER" }] });
    assert.deepEqual(access, { kind: "everyone", reason: "public" });
    assert.equal(reportAccessText(access), "Everyone (marked public)");
  });

  it("is everyone when neither the report nor its category has a role", () => {
    for (const query of [{}, { roles: [], category: null }, { roles: [], category: { roles: [] } }]) {
      const access = describeReportAccess(query);
      assert.deepEqual(access, { kind: "everyone", reason: "no-roles" });
      assert.equal(reportAccessText(access), "Everyone (no roles set)");
    }
  });

  it("combines the report's roles with its category's, once each, sorted", () => {
    const access = describeReportAccess({
      roles: [{ role: "TEACHER" }, { role: "PRINCIPAL" }],
      category: { roles: [{ role: "PRINCIPAL" }, { role: "DIRECTOR" }] },
    });
    assert.deepEqual(access, { kind: "roles", roles: ["DIRECTOR", "PRINCIPAL", "TEACHER"] });
    assert.equal(reportAccessText(access), "DIRECTOR, PRINCIPAL, TEACHER");
  });
});

describe("categoryValueFromLabel", () => {
  it("makes a URL-safe value", () => {
    assert.equal(categoryValueFromLabel("Attendance Reports"), "attendance-reports");
    assert.equal(categoryValueFromLabel("  D & F  Grades! "), "d-f-grades");
    assert.equal(categoryValueFromLabel("Español"), "espanol");
    assert.equal(categoryValueFromLabel("***"), "");
  });
});

describe("countByCategoryId", () => {
  it("counts reports per category, with uncategorized under the empty key", () => {
    assert.deepEqual(countByCategoryId([{ categoryId: "a" }, { categoryId: "a" }, { categoryId: "b" }, { categoryId: null }, {}]), {
      a: 2,
      b: 1,
      "": 2,
    });
  });
});
