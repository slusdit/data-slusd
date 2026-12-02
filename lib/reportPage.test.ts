import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterChips, summarizeFilter } from "./filterSummary";
import {
  MAX_HISTORY_ITEMS,
  REPORT_HISTORY_KEY,
  addToReportHistory,
  getReportHistory,
  getReportView,
  saveReportView,
  visibleHistory,
} from "./reportHistory";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("summarizeFilter", () => {
  it("lists a few set values and counts many", () => {
    assert.equal(summarizeFilter({ filterType: "set", values: ["9", "10"] }), "9, 10");
    assert.equal(summarizeFilter({ filterType: "set", values: ["9", "10", "11", "12"] }), "4 selected");
    assert.equal(summarizeFilter({ filterType: "set", values: [] }), "nothing selected");
    assert.equal(summarizeFilter({ filterType: "set", values: [null, "Y"] }), "(blank), Y");
  });

  it("describes text and number conditions", () => {
    assert.equal(summarizeFilter({ filterType: "text", type: "contains", filter: "alg" }), "contains alg");
    assert.equal(summarizeFilter({ filterType: "number", type: "greaterThan", filter: 90 }), "> 90");
    assert.equal(summarizeFilter({ filterType: "number", type: "inRange", filter: 1, filterTo: 5 }), "1 to 5");
    assert.equal(summarizeFilter({ filterType: "text", type: "blank" }), "is blank");
    assert.equal(summarizeFilter({ filterType: "number", type: "equals", filter: 0 }), "= 0");
  });

  it("describes dates without the time", () => {
    assert.equal(
      summarizeFilter({ filterType: "date", type: "inRange", dateFrom: "2026-08-01 00:00:00", dateTo: "2026-12-31 00:00:00" }),
      "2026-08-01 to 2026-12-31"
    );
    assert.equal(summarizeFilter({ filterType: "date", type: "lessThan", dateFrom: "2026-08-01 00:00:00" }), "< 2026-08-01");
  });

  it("joins two conditions with and / or", () => {
    const conditions = [
      { filterType: "number", type: "greaterThan", filter: 1 },
      { filterType: "number", type: "lessThan", filter: 9 },
    ];
    assert.equal(summarizeFilter({ filterType: "number", operator: "AND", conditions }), "> 1 and < 9");
    assert.equal(summarizeFilter({ filterType: "number", operator: "OR", conditions }), "> 1 or < 9");
  });

  it("falls back for something it does not recognise", () => {
    assert.equal(summarizeFilter(null), "filtered");
    assert.equal(summarizeFilter({ filterType: "text", type: "custom", filter: "x" }), "custom x");
  });
});

describe("filterChips", () => {
  it("makes one chip per filtered column with its header name", () => {
    const chips = filterChips(
      { GR: { filterType: "set", values: ["9"] }, GPA: { filterType: "number", type: "lessThan", filter: 2 } },
      (colId) => ({ GR: "Grade" })[colId]
    );
    assert.deepEqual(chips, [
      { colId: "GR", column: "Grade", summary: "9" },
      { colId: "GPA", column: "GPA", summary: "< 2" },
    ]);
  });

  it("is empty with no filters", () => {
    assert.deepEqual(filterChips({}), []);
    assert.deepEqual(filterChips(null), []);
  });
});

describe("report history", () => {
  it("puts the latest report first without duplicates", () => {
    const storage = memoryStorage();
    addToReportHistory({ id: "a", name: "A", category: "x" }, storage, 1);
    addToReportHistory({ id: "b", name: "B", category: "x" }, storage, 2);
    addToReportHistory({ id: "a", name: "A renamed", category: "x" }, storage, 3);
    assert.deepEqual(
      getReportHistory(storage).map((h) => [h.id, h.name, h.timestamp]),
      [
        ["a", "A renamed", 3],
        ["b", "B", 2],
      ]
    );
  });

  it("keeps a limited number", () => {
    const storage = memoryStorage();
    for (let i = 0; i < MAX_HISTORY_ITEMS + 5; i++) addToReportHistory({ id: String(i), name: "n", category: "c" }, storage, i);
    assert.equal(getReportHistory(storage).length, MAX_HISTORY_ITEMS);
  });

  it("survives missing, broken or wrong-shaped storage", () => {
    assert.deepEqual(getReportHistory(null), []);
    assert.deepEqual(getReportHistory(memoryStorage({ [REPORT_HISTORY_KEY]: "{not json" })), []);
    assert.deepEqual(getReportHistory(memoryStorage({ [REPORT_HISTORY_KEY]: '{"a":1}' })), []);
    assert.deepEqual(getReportHistory(memoryStorage({ [REPORT_HISTORY_KEY]: '[null,{"id":"a","name":"A"}]' })).length, 1);
    addToReportHistory({ id: "a", name: "A", category: "x" }, null);
  });

  it("shows only reports still in the user's catalogue, with current names", () => {
    const history = [
      { id: "gone", name: "Removed report", category: "x", timestamp: 3 },
      { id: "a", name: "Old name", category: "x", timestamp: 2 },
      { id: "b", name: "B", category: "x", timestamp: 1 },
    ];
    const catalogue = [
      { id: "b", name: "B" },
      { id: "a", name: "New name" },
    ];
    assert.deepEqual(visibleHistory(history, catalogue), [
      { id: "a", name: "New name" },
      { id: "b", name: "B" },
    ]);
    assert.equal(visibleHistory(history, catalogue, 1).length, 1);
  });
});

describe("report view", () => {
  it("remembers tab and chart type per report, merging changes", () => {
    const storage = memoryStorage();
    assert.equal(getReportView("r1", storage).tab, undefined);
    saveReportView("r1", { tab: "chart" }, storage);
    saveReportView("r1", { chartType: "line" }, storage);
    saveReportView("r2", { tab: "table" }, storage);
    assert.deepEqual(getReportView("r1", storage), { tab: "chart", chartType: "line" });
    assert.deepEqual(getReportView("r2", storage), { tab: "table", chartType: undefined });
  });

  it("ignores an unknown tab or broken data", () => {
    assert.deepEqual(getReportView("r", memoryStorage({ "report-view:r": '{"tab":"nope","chartType":5}' })), {
      tab: undefined,
      chartType: undefined,
    });
    assert.deepEqual(getReportView("r", memoryStorage({ "report-view:r": "oops" })), {});
  });
});
