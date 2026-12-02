import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  initialStateFromStored,
  parseStoredLayout,
  pickPersistedState,
  serializeLayout,
  shouldPersist,
  type StoredReportLayout,
} from "./reportGridState";

const fullState: any = {
  version: "36.3.0",
  columnOrder: { orderedColIds: ["Name", "SC", "Total"] },
  columnVisibility: { hiddenColIds: ["SC"] },
  sort: { sortModel: [{ colId: "Total", sort: "desc" }] },
  rowGroup: { groupColIds: ["SC"] },
  sideBar: { visible: true, position: "right", openToolPanel: null, toolPanels: {} },
  filter: { filterModel: { Name: { filterType: "text", type: "contains", filter: "a" } } },
  pagination: { page: 3, pageSize: 50 },
  rowSelection: ["1", "2"],
  scroll: { top: 100, left: 0 },
  focusedCell: { colId: "Name", rowIndex: 1, rowPinned: null },
  rowGroupExpansion: { expandedRowGroupIds: ["a"] },
};

describe("pickPersistedState", () => {
  it("keeps layout sections and drops filters, page, selection and scroll", () => {
    const picked = pickPersistedState(fullState);
    assert.deepEqual(Object.keys(picked).sort(), ["columnOrder", "columnVisibility", "rowGroup", "sideBar", "sort"]);
  });
});

describe("shouldPersist", () => {
  it("saves on layout changes", () => {
    assert.equal(shouldPersist(["columnOrder"]), true);
    assert.equal(shouldPersist(["scroll", "sort"]), true);
  });
  it("ignores initialisation, API resets and non-layout changes", () => {
    assert.equal(shouldPersist(["gridInitializing"]), false);
    assert.equal(shouldPersist(["api"]), false);
    assert.equal(shouldPersist(["filter"]), false);
    assert.equal(shouldPersist(["scroll", "focusedCell", "pagination", "rowSelection"]), false);
  });
});

describe("serializeLayout / parseStoredLayout", () => {
  it("round-trips the persisted sections with the hidden-column snapshot", () => {
    const parsed = parseStoredLayout(serializeLayout(fullState, ["SC"]));
    assert.equal(parsed?.kind, "state");
    if (parsed?.kind !== "state") return;
    assert.deepEqual(parsed.stored.defHidden, ["SC"]);
    assert.equal(parsed.stored.state.filter, undefined);
    assert.deepEqual(parsed.stored.state.columnOrder, fullState.columnOrder);
  });

  it("recognises the legacy column-state array", () => {
    const parsed = parseStoredLayout(JSON.stringify([{ colId: "Name", width: 120 }]));
    assert.equal(parsed?.kind, "legacy");
    if (parsed?.kind !== "legacy") return;
    assert.equal(parsed.columnState[0].colId, "Name");
  });

  it("returns null for missing, corrupt or unknown-version data", () => {
    assert.equal(parseStoredLayout(null), null);
    assert.equal(parseStoredLayout(""), null);
    assert.equal(parseStoredLayout("{not json"), null);
    assert.equal(parseStoredLayout("[]"), null);
    assert.equal(parseStoredLayout(JSON.stringify({ v: 99, state: {} })), null);
    assert.equal(parseStoredLayout(JSON.stringify({ v: 1 })), null);
    assert.equal(parseStoredLayout('"text"'), null);
  });
});

describe("initialStateFromStored", () => {
  const stored = (hiddenColIds: string[] | undefined, defHidden: string[]): StoredReportLayout => ({
    v: 1,
    state: {
      columnOrder: { orderedColIds: ["A", "B", "C"] },
      ...(hiddenColIds ? { columnVisibility: { hiddenColIds } } : {}),
    },
    defHidden,
  });

  it("keeps the user's own show/hide choices when the report is unchanged", () => {
    // report hides B; the user un-hid B and hid C
    const state = initialStateFromStored(stored(["C"], ["B"]), ["B"]);
    assert.deepEqual(state.columnVisibility, { hiddenColIds: ["C"] });
    assert.deepEqual(state.columnOrder, { orderedColIds: ["A", "B", "C"] });
  });

  it("hides a column the report started hiding after the layout was saved", () => {
    const state = initialStateFromStored(stored(undefined, []), ["B"]);
    assert.deepEqual(state.columnVisibility, { hiddenColIds: ["B"] });
  });

  it("shows a column the report stopped hiding after the layout was saved", () => {
    const state = initialStateFromStored(stored(["B", "C"], ["B"]), []);
    assert.deepEqual(state.columnVisibility, { hiddenColIds: ["C"] });
  });

  it("never passes non-persisted sections through", () => {
    const withFilter: StoredReportLayout = { v: 1, state: { ...fullState }, defHidden: [] };
    const state = initialStateFromStored(withFilter, []);
    assert.equal(state.filter, undefined);
    assert.equal(state.pagination, undefined);
  });
});
