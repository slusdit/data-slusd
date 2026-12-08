import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ascText, placeholderValuesFor, tnText } from "./userPlaceholders";

describe("placeholderValuesFor", () => {
  it("gives a teacher their picked school and their teacher numbers", () => {
    const values = placeholderValuesFor({
      roles: ["TEACHER"],
      schools: [11, 16],
      activeSchool: 16,
      classes: [{ sc: 16, tn: 28 }, { sc: 11, tn: 925 }, { sc: 16, tn: 28 }],
    });
    assert.deepEqual(values.asc, ["16"]);
    assert.deepEqual(values.tn, [28, 925]);
    assert.deepEqual(values.classes, [{ sc: 16, tn: 28 }, { sc: 11, tn: 925 }]);
    assert.equal(ascText(values), "16");
    assert.equal(tnText(values), "28, 925");
  });

  it("uses every assigned school when the picker is on all schools", () => {
    const values = placeholderValuesFor({ roles: ["TEACHER"], schools: ["11", "16"], activeSchool: 0 });
    assert.deepEqual(values.asc, ["11", "16"]);
    assert.deepEqual(values.tn, []);
    assert.equal(tnText(values), "");
  });

  it("is every school for an admin on all schools, one school when they pick one", () => {
    assert.equal(ascText(placeholderValuesFor({ admin: true, activeSchool: 0 })), "All schools");
    assert.equal(ascText(placeholderValuesFor({ roles: ["SUPERADMIN"], activeSchool: 9 })), "9");
  });

  it("is none when the picked school is not one of theirs, or they have no school", () => {
    assert.equal(ascText(placeholderValuesFor({ schools: [3], activeSchool: 16 })), "None");
    assert.equal(ascText(placeholderValuesFor({ schools: [], activeSchool: 0 })), "None");
  });

  it("ignores class rows that are not a school and teacher number", () => {
    assert.deepEqual(placeholderValuesFor({ classes: [{ sc: 16, tn: 0 }, { sc: "x", tn: 5 }, { sc: 16, tn: 405 }] }).tn, [405]);
  });
});
