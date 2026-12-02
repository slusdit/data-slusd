/**
 * Saved layout for the report grid, built on AG Grid's Grid State
 * (`initialState` / `onStateUpdated`). Pure helpers; the component owns
 * localStorage.
 *
 * What is remembered per report: column order, widths, pinning, visibility,
 * sort, row grouping, aggregation, pivot and the side bar.
 * What is deliberately not remembered: filters (a filter silently restored on
 * the next visit makes a report look like it is missing rows), the current
 * page, selection, scroll position and expanded groups.
 */
import type { ColumnState, GridState } from "ag-grid-community";

export const REPORT_GRID_STATE_VERSION = 1;

/** Grid State sections that are saved. Every column-state section is listed, so
 *  the saved state is complete and `partialColumnState` is not needed. */
export const PERSISTED_STATE_KEYS = [
  "aggregation",
  "columnGroup",
  "columnHeaderName",
  "columnOrder",
  "columnPinning",
  "columnSizing",
  "columnVisibility",
  "pivot",
  "rowGroup",
  "showValuesAs",
  "sideBar",
  "sort",
] as const satisfies readonly (keyof GridState)[];

export interface StoredReportLayout {
  v: typeof REPORT_GRID_STATE_VERSION;
  state: GridState;
  /** columns the report definition hid when this layout was saved */
  defHidden: string[];
}

export type ParsedLayout =
  | { kind: "state"; stored: StoredReportLayout }
  /** pre-G3 format: a bare ColumnState[] from api.getColumnState() */
  | { kind: "legacy"; columnState: ColumnState[] };

export function pickPersistedState(state: GridState): GridState {
  const picked: Record<string, unknown> = {};
  for (const key of PERSISTED_STATE_KEYS) {
    if (state[key] !== undefined) picked[key] = state[key];
  }
  return picked as GridState;
}

/** True when a stateUpdated event reports a user-visible layout change worth saving. */
export function shouldPersist(sources: readonly string[]): boolean {
  // initial state being built, or our own reset through the API
  if (sources.includes("gridInitializing") || sources.includes("api")) return false;
  return sources.some((s) => (PERSISTED_STATE_KEYS as readonly string[]).includes(s));
}

export function serializeLayout(state: GridState, defHidden: string[]): string {
  const stored: StoredReportLayout = {
    v: REPORT_GRID_STATE_VERSION,
    state: pickPersistedState(state),
    defHidden: [...defHidden],
  };
  return JSON.stringify(stored);
}

export function parseStoredLayout(raw: string | null | undefined): ParsedLayout | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (Array.isArray(parsed)) {
    return parsed.length > 0 ? { kind: "legacy", columnState: parsed as ColumnState[] } : null;
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    (parsed as StoredReportLayout).v === REPORT_GRID_STATE_VERSION &&
    typeof (parsed as StoredReportLayout).state === "object" &&
    (parsed as StoredReportLayout).state !== null
  ) {
    const stored = parsed as StoredReportLayout;
    return {
      kind: "state",
      stored: { ...stored, defHidden: Array.isArray(stored.defHidden) ? stored.defHidden : [] },
    };
  }
  return null;
}

/**
 * Initial grid state from a stored layout, reconciled with the report's
 * current hidden-column list. The user's own show/hide choices are kept, but a
 * change an editor made to the report since the layout was saved wins:
 * a column hidden since then is hidden, one un-hidden since then is shown.
 * (Columns that no longer exist are ignored by the grid; new ones are appended.)
 */
export function initialStateFromStored(stored: StoredReportLayout, currentDefHidden: string[]): GridState {
  const state = pickPersistedState(stored.state);
  const before = new Set(stored.defHidden);
  const now = new Set(currentDefHidden);
  const hidden = new Set(state.columnVisibility?.hiddenColIds ?? []);

  for (const colId of now) if (!before.has(colId)) hidden.add(colId);
  for (const colId of before) if (!now.has(colId)) hidden.delete(colId);

  return { ...state, columnVisibility: { hiddenColIds: [...hidden] } };
}
