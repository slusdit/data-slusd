import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildInterventionRows, describeGradeWindow, formatGradeLevel, formatStarLevel, gradeWindowsOf } from "./interventions";
import { DISCIPLINE_SQL, GRADES_SQL, GRADE_WINDOWS_SQL, INTERVENTIONS_SQL, STUDENTS_SQL, TERMS_SQL } from "./interventionsSql";
import { reportLimits } from "./dataScope";
import { validateQueryWhitelist } from "./sql-guard";

describe("describeGradeWindow", () => {
  it("reads the term and whether it is a progress report", () => {
    assert.deepEqual(describeGradeWindow(1, "First Quarter Progress Reports"), { mark: 1, term: "1", kind: "progress" });
    assert.deepEqual(describeGradeWindow(2, "1ST QTR Report Card"), { mark: 2, term: "1", kind: "final" });
    assert.deepEqual(describeGradeWindow(3, "2ND PRG Progress Report"), { mark: 3, term: "2", kind: "progress" });
    assert.deepEqual(describeGradeWindow(8, "Fourth Quarter"), { mark: 8, term: "4", kind: "final" });
  });

  it("skips semester windows and windows with no description", () => {
    assert.equal(describeGradeWindow(5, "1st Semester Report Card"), null);
    assert.equal(describeGradeWindow(1, " "), null);
    assert.equal(describeGradeWindow(1, null), null);
    assert.equal(describeGradeWindow(1, "Session 1"), null);
  });

  it("maps a school whose semester window sits between the quarters", () => {
    const windows = gradeWindowsOf({
      T1: "1st Quarter Progress Report",
      T2: "1st Quarter Report Card",
      T3: "2nd Quarter Progress Report",
      T4: "2nd Quarter Report Card",
      T5: "1st Semester Report Card",
      T6: "3rd Quarter Progress Report",
      T7: "3rd Quarter Report Card",
    });
    assert.deepEqual(
      windows.map((w) => `${w.mark}:${w.term}${w.kind[0]}`),
      ["1:1p", "2:1f", "3:2p", "4:2f", "6:3p", "7:3f"]
    );
  });
});

describe("formatting", () => {
  it("names STAR levels 1 to 4 only", () => {
    assert.equal(formatStarLevel(1), "Level 1");
    assert.equal(formatStarLevel("4"), "Level 4");
    assert.equal(formatStarLevel(null), "");
    assert.equal(formatStarLevel(0), "");
    assert.equal(formatStarLevel(5), "");
  });

  it("shows grade levels as staff read them", () => {
    assert.equal(formatGradeLevel(0), "K");
    assert.equal(formatGradeLevel(-1), "TK");
    assert.equal(formatGradeLevel(7), "7");
    assert.equal(formatGradeLevel(null), "");
  });
});

describe("buildInterventionRows", () => {
  const secondary = { SC: 16, T1: "1st Quarter Progress Report", T2: "1st Quarter Report Card", T3: "2nd Quarter Progress Report" };
  const terms = [
    ...["1", "2", "3", "4"].map((TM) => ({ SC: 16, TM })),
    ...["1", "2", "3"].map((TM) => ({ SC: 2, TM })),
  ];
  const students = [
    { ID: 100, SC: 16, LN: "Zed", FN: "Amy", GR: 10, EL: 1, SPED: 0, READING: 2, MATH: 1, EARLYLIT: null },
    { ID: 200, SC: 2, LN: "Able", FN: "Bo", GR: 0, EL: 0, SPED: 1, READING: null, MATH: null, EARLYLIT: 3 },
    { ID: 300, SC: 16, LN: "Quiet", FN: "Cy", GR: 9, EL: 0, SPED: 0, READING: 4, MATH: 4, EARLYLIT: null },
  ];

  const rows = buildInterventionRows({
    students,
    terms,
    gradeWindows: [secondary, { SC: 2, T1: " ", T2: " " }],
    grades: [{ ID: 100, F1: 2, F2: 1, F3: 3 }],
    discipline: [
      { ID: 100, TM: "1", REFERRALS: 2, SUSDAYS: 1.5, COST: 0 },
      { ID: 200, TM: "2", REFERRALS: 1, SUSDAYS: 0, COST: 1 },
      { ID: 999, TM: "1", REFERRALS: 5, SUSDAYS: 0, COST: 0 },
    ],
    interventions: [
      { ID: 200, TM: "1", ACADEMIC: 2, BEHAVIORAL: 0, ATTENDANCE: 3, COST: 0 },
      { ID: 300, TM: "1", ACADEMIC: 0, BEHAVIORAL: 0, ATTENDANCE: 0, COST: 0 },
    ],
  });

  it("gives one row per student per term with something recorded, by name then term", () => {
    assert.deepEqual(
      rows.map((row) => `${row.lastName} ${row.quarter}`),
      ["Able T1", "Able T2", "Zed Q1", "Zed Q2"]
    );
  });

  it("puts each F count on its own term's progress report or report card", () => {
    const [q1, q2] = rows.filter((row) => row.id === 100);
    assert.equal(q1.progressReportFs, 2);
    assert.equal(q1.finalGradeFs, 1);
    assert.equal(q1.referrals, 2);
    assert.equal(q1.suspensionDays, 1.5);
    assert.equal(q2.progressReportFs, 3);
    assert.equal(q2.finalGradeFs, 0);
    assert.equal(q2.referrals, 0);
    assert.equal(q1.elaStarBand, "Level 2");
    assert.equal(q1.mathStarBand, "Level 1");
    assert.equal(q1.isEL, true);
    assert.equal(q1.grade, "10");
  });

  it("leaves F counts blank where the school has no letter grades, and uses early literacy for ELA", () => {
    const [t1, t2] = rows.filter((row) => row.id === 200);
    assert.equal(t1.progressReportFs, null);
    assert.equal(t1.finalGradeFs, null);
    assert.equal(t1.academicInterventionLevel, 2);
    assert.equal(t1.attendanceInterventionLevel, 3);
    assert.equal(t1.costReferralSubmitted, false);
    assert.equal(t1.elaStarBand, "Level 3");
    assert.equal(t1.mathStarBand, "");
    assert.equal(t1.isSped, true);
    assert.equal(t1.grade, "K");
    assert.equal(t2.costReferralSubmitted, true);
    assert.equal(t2.referrals, 1);
  });

  it("lists nobody with nothing recorded, and nobody outside the students in scope", () => {
    assert.equal(rows.some((row) => row.id === 300), false);
    assert.equal(rows.some((row) => row.id === 999), false);
  });
});

describe("the queries", () => {
  const all = { STUDENTS_SQL, TERMS_SQL, GRADE_WINDOWS_SQL, GRADES_SQL, DISCIPLINE_SQL, INTERVENTIONS_SQL };

  it("are read-only and limited by school", () => {
    for (const [name, sql] of Object.entries(all)) {
      assert.doesNotThrow(() => validateQueryWhitelist(sql), name);
      assert.equal(reportLimits(sql).school, true, name);
    }
  });

  it("limit every student-level query to a teacher's own students", () => {
    for (const sql of [STUDENTS_SQL, GRADES_SQL, DISCIPLINE_SQL, INTERVENTIONS_SQL]) {
      assert.equal(reportLimits(sql).students, true);
    }
  });
});
