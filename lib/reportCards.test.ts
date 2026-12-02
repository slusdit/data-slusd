import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cardColumns, cardTitleColumn, formatCardValue, rowStudentKey, searchRows } from "./reportCards";

const rows = [
  { ID: 1001, SC: 60, Student: "Rivera, Ana", GR: 9, "Att %": 91.25, Secret: "x" },
  { ID: 1002, SC: 60, Student: "Chen, Bo", GR: 10, "Att %": 100, Secret: "y" },
  { ID: 12345, SC: 2, Student: "Okafor, Dee", GR: 9, "Att %": null, Secret: "z" },
];

describe("cardColumns", () => {
  it("keeps report order and drops hidden columns whatever their case", () => {
    assert.deepEqual(cardColumns(rows, ["SECRET", "sc"]), ["ID", "Student", "GR", "Att %"]);
    assert.deepEqual(cardColumns([], ["SECRET"]), []);
  });
});

describe("cardTitleColumn", () => {
  it("picks the first text column", () => {
    assert.equal(cardTitleColumn(["ID", "SC", "Student", "GR"], rows), "Student");
  });

  it("falls back to the first column when everything is numeric", () => {
    assert.equal(cardTitleColumn(["ID", "GR"], rows), "ID");
    assert.equal(cardTitleColumn([], rows), undefined);
  });
});

describe("formatCardValue", () => {
  it("formats numbers, percents, booleans, dates and blanks", () => {
    assert.equal(formatCardValue(1234567), "1,234,567");
    assert.equal(formatCardValue(3.14159), "3.14");
    assert.equal(formatCardValue(91.25, "Att %"), "91.3%");
    assert.equal(formatCardValue(true), "Yes");
    assert.equal(formatCardValue(null), "");
    assert.equal(formatCardValue("  text "), "text");
    assert.equal(formatCardValue(new Date(Date.UTC(2026, 7, 12))), "2026-08-12");
    assert.equal(formatCardValue(new Date(Date.UTC(2026, 7, 12, 14, 30))), "2026-08-12 14:30");
    assert.equal(formatCardValue(new Date("nope")), "");
  });
});

describe("searchRows", () => {
  const columns = ["ID", "Student", "GR", "Att %"];

  it("matches every word, in any column and any case", () => {
    assert.deepEqual(searchRows(rows, columns, "RIVERA").map((r) => r.ID), [1001]);
    assert.deepEqual(searchRows(rows, columns, "9 dee").map((r) => r.ID), [12345]);
    assert.deepEqual(searchRows(rows, columns, "nobody"), []);
    assert.equal(searchRows(rows, columns, "  ").length, 3);
  });

  it("finds an id typed without separators", () => {
    assert.deepEqual(searchRows(rows, columns, "12345").map((r) => r.ID), [12345]);
  });

  it("does not search hidden columns", () => {
    assert.deepEqual(searchRows(rows, columns, "z"), []);
  });
});

describe("rowStudentKey", () => {
  it("needs both an id and a school code", () => {
    assert.deepEqual(rowStudentKey({ id: 5, sc: 60 }), { column: "id", id: "5", sc: "60" });
    assert.deepEqual(rowStudentKey(rows[0]), { column: "ID", id: "1001", sc: "60" });
    assert.equal(rowStudentKey({ ID: 5 }), null);
    assert.equal(rowStudentKey({ ID: null, SC: 60 }), null);
  });
});
