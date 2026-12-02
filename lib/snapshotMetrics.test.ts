import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  gradeLabel,
  gradeSchoolYear,
  latestGradeTerm,
  readAttendanceTotals,
  summarizeAttendance,
  summarizeChronic,
  summarizeDfGrades,
  summarizeEnrollment,
} from "./snapshotMetrics";
import { ATTENDANCE_SQL, ENROLLMENT_SQL } from "./snapshotSql";
import { validateQueryWhitelist } from "./sql-guard";

describe("enrollment card", () => {
  it("totals the grades and orders them TK, K, 1...", () => {
    const card = summarizeEnrollment([
      { GR: 1, N: 60 },
      { GR: -1, N: 20 },
      { GR: 0, N: 55 },
      { GR: 2, N: 0 },
    ]);
    assert.equal(card.status, "ok");
    if (card.status !== "ok") return;
    assert.equal(card.value, "135");
    assert.deepEqual(card.bars, [
      { label: "TK", value: 20 },
      { label: "K", value: 55 },
      { label: "1", value: 60 },
    ]);
    assert.equal(card.detail, "Active students in 3 grade levels");
  });

  it("uses thousands separators and names a single grade", () => {
    const card = summarizeEnrollment([{ GR: 9, N: 2616 }]);
    assert.equal(card.status === "ok" && card.value, "2,616");
    assert.equal(card.status === "ok" && card.detail, "All in grade 9");
  });

  it("is empty with no students", () => {
    assert.equal(summarizeEnrollment([]).status, "empty");
    assert.equal(gradeLabel(-1), "TK");
    assert.equal(gradeLabel(0), "K");
    assert.equal(gradeLabel(12), "12");
  });
});

describe("attendance and chronic absence cards", () => {
  const totals = readAttendanceTotals({ students: 2616, enrolledDays: 186401, absentDays: 5995, eligible: 2599, chronic: 174 });

  it("works out the attendance rate from days", () => {
    const card = summarizeAttendance(totals);
    assert.equal(card.status === "ok" && card.value, "96.8%");
    assert.equal(card.status === "ok" && card.detail, "5,995 absences in 186,401 student days, year to date");
  });

  it("counts chronic absence among students enrolled 31+ days", () => {
    const card = summarizeChronic(totals);
    assert.equal(card.status === "ok" && card.value, "174");
    assert.equal(card.status === "ok" && card.detail, "6.7% of 2,599 students enrolled 31+ days");
  });

  it("is empty before there are school days, and reads missing or odd values as zero", () => {
    const none = readAttendanceTotals(undefined);
    assert.deepEqual(none, { students: 0, enrolledDays: 0, absentDays: 0, eligible: 0, chronic: 0 });
    assert.equal(summarizeAttendance(none).status, "empty");
    assert.equal(summarizeChronic(none).status, "empty");
    assert.equal(readAttendanceTotals({ enrolledDays: "12", absentDays: null, chronic: BigInt(3) }).enrolledDays, 12);
    assert.equal(readAttendanceTotals({ chronic: BigInt(3) }).chronic, 3);
  });

  it("shows 100% with no absences", () => {
    const card = summarizeAttendance({ students: 10, enrolledDays: 700, absentDays: 0, eligible: 10, chronic: 0 });
    assert.equal(card.status === "ok" && card.value, "100.0%");
  });
});

describe("D and F card", () => {
  it("picks the latest term in the order terms happen", () => {
    assert.equal(latestGradeTerm(["PRG1", "GRD1"]), "GRD1");
    assert.equal(latestGradeTerm(["GRD1", "PRG2", "PRG1"]), "PRG2");
    assert.equal(latestGradeTerm(["SEM1", "GRD2", "PRG3"]), "PRG3");
    assert.equal(latestGradeTerm(["GRD4", "SEM2", "GRD3"]), "SEM2");
    assert.equal(latestGradeTerm(["ODD", "PRG1"]), "PRG1");
    assert.equal(latestGradeTerm([]), null);
  });

  it("maps the Aeries year code to the grade distribution year", () => {
    assert.equal(gradeSchoolYear(26), "2026-2027");
    assert.equal(gradeSchoolYear(25), "2025-2026");
  });

  it("reports students with a D or F out of students graded", () => {
    const card = summarizeDfGrades("GRD1", BigInt(2500), BigInt(625));
    assert.equal(card.status === "ok" && card.value, "625");
    assert.equal(card.status === "ok" && card.detail, "25.0% of 2,500 students with marks in GRD1");
    assert.equal(card.status === "ok" && card.href, "/gradedistribution");
  });

  it("is empty with no term or no grades", () => {
    assert.equal(summarizeDfGrades(null, 0, 0).status, "empty");
    assert.equal(summarizeDfGrades("GRD1", 0, 0).status, "empty");
  });
});

describe("snapshot SQL", () => {
  it("is read-only and scoped by the session's school placeholder", () => {
    for (const sql of [ENROLLMENT_SQL, ATTENDANCE_SQL]) {
      assert.doesNotThrow(() => validateQueryWhitelist(sql));
      assert.equal(sql.split("@@asc").length - 1, 1, "exactly one school scope");
      assert.match(sql, /stu\.SC = @@asc/);
      assert.doesNotMatch(sql, /\$\{/);
    }
  });
});
