// Saved report views: a named way of looking at one report that a user keeps for
// themselves (columns, sort, grouping, pivot, filters, tab and chart type).
//
// Pure helpers. The saved JSON is untrusted when it comes back (older version, edited
// by hand, a column since removed) and always goes through parseViewState.
//
// Unlike the automatically remembered layout (lib/reportGridState), a view does keep
// filters: the user named it and chose it, and the filter chips above the grid show
// what is filtered.
import type { GridState } from "ag-grid-community";
import { REPORT_TABS } from "./reportHistory";
import { initialStateFromStored, pickPersistedState, REPORT_GRID_STATE_VERSION } from "./reportGridState";

export const VIEW_STATE_VERSION = 1;
export const MAX_VIEWS_PER_REPORT = 20;
export const MAX_VIEW_NAME_LENGTH = 80;
/** A view is a layout, not data: refuse anything bigger than this when serialized. */
export const MAX_VIEW_STATE_BYTES = 200_000;

export type SavedViewState = {
  v: typeof VIEW_STATE_VERSION;
  /** the saved Grid State sections, plus `filter` */
  grid: GridState;
  /** columns the report definition hid when the view was saved */
  defHidden: string[];
  tab?: string;
  chartType?: string;
};

/** A view as the report page holds it. */
export type ReportViewRow = {
  id: string;
  name: string;
  isDefault: boolean;
  state: SavedViewState;
};

/** The view for what the grid shows now. */
export function buildViewState(
  gridState: GridState,
  defHidden: readonly string[],
  extras: { tab?: string; chartType?: string } = {}
): SavedViewState {
  const grid: GridState = pickPersistedState(gridState);
  if (gridState.filter) grid.filter = gridState.filter;
  return {
    v: VIEW_STATE_VERSION,
    grid,
    defHidden: [...defHidden],
    ...(extras.tab ? { tab: extras.tab } : {}),
    ...(extras.chartType ? { chartType: extras.chartType } : {}),
  };
}

/** A stored view state, or null when it is not one this version understands. */
export function parseViewState(raw: unknown): SavedViewState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (value.v !== VIEW_STATE_VERSION) return null;
  if (!value.grid || typeof value.grid !== "object" || Array.isArray(value.grid)) return null;
  const source = value.grid as GridState;
  const grid: GridState = pickPersistedState(source);
  if (source.filter && typeof source.filter === "object") grid.filter = source.filter;
  return {
    v: VIEW_STATE_VERSION,
    grid,
    defHidden: Array.isArray(value.defHidden) ? value.defHidden.filter((id): id is string => typeof id === "string") : [],
    ...(typeof value.tab === "string" && REPORT_TABS.includes(value.tab) ? { tab: value.tab } : {}),
    ...(typeof value.chartType === "string" && value.chartType.length <= 40 ? { chartType: value.chartType } : {}),
  };
}

/**
 * The Grid State to hand to api.setState for a view. Hidden columns are reconciled
 * with the report as it is now (a column an editor has hidden since stays hidden), as
 * for the remembered layout. Sections the view does not carry are reset by setState,
 * so applying a view without filters clears the current ones.
 */
export function gridStateForView(view: SavedViewState, currentDefHidden: string[]): GridState {
  const state = initialStateFromStored(
    { v: REPORT_GRID_STATE_VERSION, state: view.grid, defHidden: view.defHidden },
    currentDefHidden
  );
  return view.grid.filter ? { ...state, filter: view.grid.filter } : state;
}

/** A view name as stored: trimmed, single spaces, no control characters; null when empty or too long. */
export function cleanViewName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const cleaned = name
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > MAX_VIEW_NAME_LENGTH) return null;
  return cleaned;
}

export function viewStateSize(state: SavedViewState): number {
  return JSON.stringify(state).length;
}

/** Views by name, the default first. */
export function sortViews<T extends { name: string; isDefault: boolean }>(views: readonly T[]): T[] {
  return [...views].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name));
}
