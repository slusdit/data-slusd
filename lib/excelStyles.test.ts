import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { REPORT_EXCEL_STYLES, XL_DECIMAL, XL_INTEGER, XL_PERCENT, XL_TOTALS, numberExcelClass } from "./excelStyles";

describe("numberExcelClass", () => {
  it("uses the percent format for percent columns whatever the values", () => {
    assert.equal(numberExcelClass([{ "UPP %": 12 }], "UPP %", true), XL_PERCENT);
  });
  it("uses the integer format when every value is whole", () => {
    assert.equal(numberExcelClass([{ Total: 12 }, { Total: null }, { Total: 1500 }], "Total", false), XL_INTEGER);
  });
  it("uses the decimal format as soon as one value has a fraction", () => {
    assert.equal(numberExcelClass([{ GPA: 3 }, { GPA: 3.25 }], "GPA", false), XL_DECIMAL);
  });
  it("falls back to integer for empty or non-numeric data", () => {
    assert.equal(numberExcelClass([], "Total", false), XL_INTEGER);
    assert.equal(numberExcelClass([{ Total: "n/a" }], "Total", false), XL_INTEGER);
  });
});

describe("REPORT_EXCEL_STYLES", () => {
  it("defines a style for every class the grids assign, plus the header", () => {
    const ids = REPORT_EXCEL_STYLES.map((s) => s.id);
    for (const id of ["header", XL_INTEGER, XL_DECIMAL, XL_PERCENT, XL_TOTALS]) {
      assert.ok(ids.includes(id), `missing style ${id}`);
    }
    assert.equal(new Set(ids).size, ids.length);
  });
});
