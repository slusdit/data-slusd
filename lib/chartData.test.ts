import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  HEATMAP_VALUE_KEY,
  HEATMAP_Y_KEY,
  aggregateByCategory,
  boxPlotByCategory,
  boxPlotKey,
  fiveNumberSummary,
  heatmapCells,
  toChartNumber,
} from "./chartData";

describe("toChartNumber", () => {
  it("parses numbers and numeric strings", () => {
    assert.equal(toChartNumber(12), 12);
    assert.equal(toChartNumber("12"), 12);
    assert.equal(toChartNumber(" 1,250 "), 1250);
    assert.equal(toChartNumber("87.5%"), 87.5);
  });
  it("returns undefined for blanks and text", () => {
    assert.equal(toChartNumber(""), undefined);
    assert.equal(toChartNumber(null), undefined);
    assert.equal(toChartNumber("Garfield"), undefined);
    assert.equal(toChartNumber(NaN), undefined);
  });
});

describe("aggregateByCategory", () => {
  const rows = [
    { Date: "08/13/2026", SC: "1", Tardy: 5, Absent: "2" },
    { Date: "08/13/2026", SC: "2", Tardy: 3, Absent: "1" },
    { Date: "08/14/2026", SC: "1", Tardy: 7, Absent: "" },
    { Date: "08/14/2026", SC: "2", Tardy: 1, Absent: "4" },
    { Date: "", SC: "3", Tardy: 99, Absent: "99" },
  ];

  it("sums every y key per category in first-seen order", () => {
    const out = aggregateByCategory(rows, "Date", ["Tardy", "Absent"]);
    assert.deepEqual(
      out.map((r) => [r.Date, r.Tardy, r.Absent]),
      [
        ["08/13/2026", 8, 3],
        ["08/14/2026", 8, 4],
      ]
    );
  });

  it("keeps the first row's other columns", () => {
    const out = aggregateByCategory(rows, "Date", ["Tardy"]);
    assert.equal(out[0].SC, "1");
  });

  it("returns the input untouched when categories are unique", () => {
    const single = rows.filter((r) => r.SC === "1");
    assert.equal(aggregateByCategory(single, "Date", ["Tardy"]), single);
  });

  it("leaves non-numeric y values alone when nothing numeric is summed", () => {
    const text = [
      { Date: "a", Label: "x" },
      { Date: "a", Label: "y" },
    ];
    assert.deepEqual(aggregateByCategory(text, "Date", ["Label"]), [{ Date: "a", Label: "x" }]);
  });

  it("is a no-op without an x key or y keys", () => {
    assert.equal(aggregateByCategory(rows, "", ["Tardy"]), rows);
    assert.equal(aggregateByCategory(rows, "Date", []), rows);
  });
});

describe("heatmapCells", () => {
  const rows = [
    { Date: "08/13", SC: "1", Tardy: 5, Absent: "2" },
    { Date: "08/13", SC: "2", Tardy: 3, Absent: "" },
    { Date: "08/14", SC: "1", Tardy: 7, Absent: "n/a" },
  ];

  it("sums per category, then emits one cell per category per measure", () => {
    assert.deepEqual(heatmapCells(rows, "Date", ["Tardy", "Absent"]), [
      { Date: "08/13", [HEATMAP_Y_KEY]: "Tardy", [HEATMAP_VALUE_KEY]: 8 },
      { Date: "08/13", [HEATMAP_Y_KEY]: "Absent", [HEATMAP_VALUE_KEY]: 2 },
      { Date: "08/14", [HEATMAP_Y_KEY]: "Tardy", [HEATMAP_VALUE_KEY]: 7 },
    ]);
  });

  it("returns nothing without an x key or y keys", () => {
    assert.deepEqual(heatmapCells(rows, "", ["Tardy"]), []);
    assert.deepEqual(heatmapCells(rows, "Date", []), []);
  });
});

describe("fiveNumberSummary", () => {
  it("interpolates quartiles like PERCENTILE.INC", () => {
    assert.deepEqual(fiveNumberSummary([4, 1, 3, 2]), { min: 1, q1: 1.75, median: 2.5, q3: 3.25, max: 4 });
    assert.deepEqual(fiveNumberSummary([1, 2, 3, 4, 5]), { min: 1, q1: 2, median: 3, q3: 4, max: 5 });
  });
  it("handles one value and none", () => {
    assert.deepEqual(fiveNumberSummary([7]), { min: 7, q1: 7, median: 7, q3: 7, max: 7 });
    assert.equal(fiveNumberSummary([]), undefined);
  });
});

describe("boxPlotByCategory", () => {
  const rows = [
    { School: "A", GPA: 2, Credits: "10" },
    { School: "B", GPA: 3.5, Credits: "" },
    { School: "A", GPA: 4, Credits: "30" },
    { School: "A", GPA: 3, Credits: "20" },
    { School: "", GPA: 99, Credits: "99" },
  ];

  it("summarises the spread of each y key per category without summing", () => {
    const out = boxPlotByCategory(rows, "School", ["GPA", "Credits"]);
    assert.equal(out.length, 2);
    assert.equal(out[0].School, "A");
    assert.equal(out[0][boxPlotKey("GPA", "min")], 2);
    assert.equal(out[0][boxPlotKey("GPA", "median")], 3);
    assert.equal(out[0][boxPlotKey("GPA", "max")], 4);
    assert.equal(out[0][boxPlotKey("Credits", "q1")], 15);
    assert.equal(out[0][boxPlotKey("Credits", "q3")], 25);
  });

  it("omits the statistics of a y key with no numeric values in a category", () => {
    const b = boxPlotByCategory(rows, "School", ["GPA", "Credits"])[1];
    assert.equal(b[boxPlotKey("GPA", "median")], 3.5);
    assert.equal(boxPlotKey("Credits", "median") in b, false);
  });

  it("returns nothing without an x key or y keys", () => {
    assert.deepEqual(boxPlotByCategory(rows, "", ["GPA"]), []);
    assert.deepEqual(boxPlotByCategory(rows, "School", []), []);
  });
});
