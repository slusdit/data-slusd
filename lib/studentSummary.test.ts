import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatGrade,
  formatIsoDate,
  formatPhone,
  parseStudentKey,
  studentHref,
  toIsoDate,
  toStudentSummary,
  userCanViewStudentAt,
} from "./studentSummary";

describe("userCanViewStudentAt", () => {
  it("allows a user assigned to the school, and admins anywhere", () => {
    assert.equal(userCanViewStudentAt({ schools: ["2", "60"] }, 60), true);
    assert.equal(userCanViewStudentAt({ schools: ["2", "60"] }, "2"), true);
    assert.equal(userCanViewStudentAt({ admin: true, schools: [] }, 60), true);
  });

  it("refuses other schools, no schools and no user", () => {
    assert.equal(userCanViewStudentAt({ schools: ["2"] }, 60), false);
    assert.equal(userCanViewStudentAt({ schools: ["6"] }, 60), false);
    assert.equal(userCanViewStudentAt({}, 60), false);
    assert.equal(userCanViewStudentAt(null, 60), false);
    // district-wide code 0 in the list is not a pass for every school
    assert.equal(userCanViewStudentAt({ schools: ["0"] }, 60), false);
  });
});

describe("parseStudentKey", () => {
  it("accepts digits only, within the column ranges", () => {
    assert.deepEqual(parseStudentKey("60", "123456"), { sc: 60, id: 123456 });
    assert.deepEqual(parseStudentKey(2, 99), { sc: 2, id: 99 });
    assert.deepEqual(parseStudentKey(" 60 ", "7"), { sc: 60, id: 7 });
  });

  it("rejects anything else", () => {
    for (const [sc, id] of [
      ["60", "1 or 1=1"],
      ["60; drop table stu", "1"],
      ["", "1"],
      ["60", ""],
      ["60", "0"],
      ["-1", "5"],
      ["99999", "5"],
      ["60", "99999999999"],
      ["60", "1.5"],
      [null, undefined],
    ]) {
      assert.equal(parseStudentKey(sc, id), null, `${sc} / ${id}`);
    }
  });
});

describe("student formatting", () => {
  it("links to the student page", () => {
    assert.equal(studentHref(60, 123), "/60/student/123");
  });

  it("shows kindergarten as K", () => {
    assert.equal(formatGrade(0), "K");
    assert.equal(formatGrade(9), "9");
    assert.equal(formatGrade(null), "");
  });

  it("formats ten-digit phones and leaves others alone", () => {
    assert.equal(formatPhone("5105550100"), "(510) 555-0100");
    assert.equal(formatPhone("555-0100"), "555-0100");
    assert.equal(formatPhone(null), "");
  });

  it("keeps the stored calendar date whatever the server time zone", () => {
    assert.equal(toIsoDate(new Date(Date.UTC(2012, 2, 9))), "2012-03-09");
    assert.equal(toIsoDate("2012-03-09T00:00:00.000Z"), "2012-03-09");
    assert.equal(toIsoDate(null), "");
    assert.equal(formatIsoDate("2012-03-09"), "3/9/2012");
    assert.equal(formatIsoDate(""), "");
  });

  it("turns a STU row into plain strings", () => {
    assert.deepEqual(
      toStudentSummary({ ID: 123, SC: 60, LN: "Rivera ", FN: "Ana", GR: 0, PG: null, BD: new Date(Date.UTC(2020, 0, 5)), TL: "5105550100" }),
      {
        id: "123",
        sc: "60",
        lastName: "Rivera",
        firstName: "Ana",
        grade: "K",
        parent: "",
        birthDate: "2020-01-05",
        phone: "(510) 555-0100",
      }
    );
  });
});
