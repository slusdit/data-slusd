import "server-only";

import prisma from "./db";
import { parseViewState, sortViews, type ReportViewRow } from "./reportViews";

/** One user's saved views of one report, default first. The caller has already checked report access. */
export async function getReportViews(userId: string, queryId: string): Promise<ReportViewRow[]> {
  const rows = await prisma.reportView.findMany({
    where: { userId, queryId },
    select: { id: true, name: true, isDefault: true, state: true },
  });
  const views: ReportViewRow[] = [];
  for (const row of rows) {
    const state = parseViewState(row.state);
    if (state) views.push({ id: row.id, name: row.name, isDefault: row.isDefault, state });
  }
  return sortViews(views);
}
