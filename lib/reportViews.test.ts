import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { GridState } from "ag-grid-community";
import {
  MAX_VIEW_NAME_LENGTH,
  buildViewState,
  cleanViewName,
  gridStateForView,
  parseViewState,
  sortViews,
  viewStateSize,
} from "./reportViews";

const gridState = {
  sort: { sortModel: [{ colId: "GPA", sort: "desc" }] },
  columnVisibility: { hiddenColIds: ["SN"] },
  columnOrder: { orderedColIds: ["Student", "GPA", "SN"] },
  filter: { filterModel: { GR: { filterType: "set", values: ["9"] } } },
  // not part of a view
  pagination: { page: 3, pageSize: 50 },
  scroll: { top: 400, left: 0 },
  rowSelection: ["1", "2"],
} as unknown as GridState;

describe("buildViewState", () => {
  it("keeps the layout and the filters, not the page, scroll or selection", () => {
    const view = buildViewState(gridState, ["SN"], { tab: "table", chartType: "line" });
    assert.deepEqual(Object.keys(view.grid).sort(), ["columnOrder", "columnVisibility", "filter", "sort"]);
    assert.deepEqual(view.defHidden, ["SN"]);
    assert.equal(view.tab, "table");
    assert.equal(view.chartType, "line");
    assert.equal(view.v, 1);
  });

  it("has no filter section when nothing is filtered", () => {
    const view = buildViewState({ sort: gridState.sort } as GridState, []);
    assert.equal("filter" in view.grid, false);
    assert.equal("tab" in view, false);
  });
});

describe("parseViewState", () => {
  it("round-trips a built view through JSON", () => {
    const view = buildViewState(gridState, ["SN"], { tab: "both", chartType: "bar" });
    assert.deepEqual(parseViewState(JSON.parse(JSON.stringify(view))), view);
  });

  it("rejects other versions and shapes", () => {
    for (const raw of [null, "x", [], {}, { v: 2, grid: {} }, { v: 1 }, { v: 1, grid: [] }, { v: 1, grid: "no" }]) {
      assert.equal(parseViewState(raw), null);
    }
  });

  it("drops sections and values a view does not carry", () => {
    const parsed = parseViewState({
      v: 1,
      grid: { sort: gridState.sort, pagination: { page: 9 }, scroll: { top: 1 }, somethingElse: true },
      defHidden: ["SN", 5, null],
      tab: "nope",
      chartType: 7,
      extra: "ignored",
    });
    assert.deepEqual(Object.keys(parsed!.grid), ["sort"]);
    assert.deepEqual(parsed!.defHidden, ["SN"]);
    assert.equal("tab" in parsed!, false);
    assert.equal("chartType" in parsed!, false);
    assert.equal("extra" in parsed!, false);
  });
});

describe("gridStateForView", () => {
  it("carries the filters and keeps a column hidden that the report has hidden since", () => {
    const view = buildViewState(gridState, ["SN"]);
    const state = gridStateForView(view, ["SN", "Secret"]);
    assert.deepEqual(state.filter, gridState.filter);
    assert.deepEqual([...(state.columnVisibility?.hiddenColIds ?? [])].sort(), ["SN", "Secret"]);
  });

  it("shows a column the report has un-hidden since, and has no filter section without filters", () => {
    const view = buildViewState({ columnVisibility: { hiddenColIds: ["SN", "Mine"] } } as GridState, ["SN"]);
    const state = gridStateForView(view, []);
    assert.deepEqual(state.columnVisibility?.hiddenColIds, ["Mine"]);
    assert.equal("filter" in state, false);
  });
});

describe("view names and order", () => {
  it("cleans a name", () => {
    assert.equal(cleanViewName("  9th   grade \n only "), "9th grade only");
    assert.equal(cleanViewName(""), null);
    assert.equal(cleanViewName("   "), null);
    assert.equal(cleanViewName(5), null);
    assert.equal(cleanViewName("x".repeat(MAX_VIEW_NAME_LENGTH)), "x".repeat(MAX_VIEW_NAME_LENGTH));
    assert.equal(cleanViewName("x".repeat(MAX_VIEW_NAME_LENGTH + 1)), null);
  });

  it("puts the default first, then by name", () => {
    const views = [
      { name: "b", isDefault: false },
      { name: "c", isDefault: true },
      { name: "a", isDefault: false },
    ];
    assert.deepEqual(sortViews(views).map((v) => v.name), ["c", "a", "b"]);
  });

  it("measures a view", () => {
    assert.ok(viewStateSize(buildViewState(gridState, [])) > 50);
  });
});
