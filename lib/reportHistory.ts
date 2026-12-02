// What a user last did with reports, kept in this browser's localStorage: the reports
// they opened recently, and the view (tab and chart type) they left each report in.
// Nothing here is sent to the server, and none of it grants access: a remembered report
// the user can no longer open is dropped by the caller (see visibleHistory).

export type ReportHistoryEntry = { id: string; name: string; category: string; timestamp: number };

export const REPORT_HISTORY_KEY = "slusd-query-history";
export const MAX_HISTORY_ITEMS = 10;

type StorageLike = Pick<Storage, "getItem" | "setItem">;
const browserStorage = (): StorageLike | null => (typeof window === "undefined" ? null : window.localStorage);

export function getReportHistory(storage: StorageLike | null = browserStorage()): ReportHistoryEntry[] {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(REPORT_HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.id === "string") : [];
  } catch {
    return [];
  }
}

/** Put a report at the front of the history, without duplicates. */
export function addToReportHistory(
  report: { id: string; name: string; category: string },
  storage: StorageLike | null = browserStorage(),
  now: number = Date.now()
): void {
  if (!storage) return;
  try {
    const history = [
      { ...report, timestamp: now },
      ...getReportHistory(storage).filter((entry) => entry.id !== report.id),
    ].slice(0, MAX_HISTORY_ITEMS);
    storage.setItem(REPORT_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // storage full or blocked: recents are a convenience, not worth an error
  }
}

/**
 * History limited to reports in the user's current catalogue, with their current names.
 * A report that was deleted, or that the user lost access to, disappears from recents.
 */
export function visibleHistory<T extends { id: string }>(history: ReportHistoryEntry[], catalogue: readonly T[], limit = 5): T[] {
  const byId = new Map(catalogue.map((report) => [report.id, report]));
  return history
    .map((entry) => byId.get(entry.id))
    .filter((report): report is T => report !== undefined)
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Per-report view
// ---------------------------------------------------------------------------

export type ReportView = { tab?: string; chartType?: string };
export const REPORT_TABS = ["both", "chart", "table"];
const viewKey = (reportId: string) => `report-view:${reportId}`;

export function getReportView(reportId: string, storage: StorageLike | null = browserStorage()): ReportView {
  if (!storage) return {};
  try {
    const parsed = JSON.parse(storage.getItem(viewKey(reportId)) ?? "{}");
    if (!parsed || typeof parsed !== "object") return {};
    return {
      tab: REPORT_TABS.includes(parsed.tab) ? parsed.tab : undefined,
      chartType: typeof parsed.chartType === "string" ? parsed.chartType : undefined,
    };
  } catch {
    return {};
  }
}

export function saveReportView(reportId: string, view: ReportView, storage: StorageLike | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(viewKey(reportId), JSON.stringify({ ...getReportView(reportId, storage), ...view }));
  } catch {
    // see addToReportHistory
  }
}
