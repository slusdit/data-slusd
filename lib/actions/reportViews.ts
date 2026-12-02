"use server";

import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { getSessionUser } from "@/lib/authGuard";
import { userCanRunQuery } from "@/lib/authorization";
import {
  MAX_VIEWS_PER_REPORT,
  MAX_VIEW_STATE_BYTES,
  cleanViewName,
  parseViewState,
  viewStateSize,
  type ReportViewRow,
} from "@/lib/reportViews";
import { getReportViews } from "@/lib/reportViewsQuery";

// Saved report views belong to one user. Every action here works on the session user's
// own rows only (the user id never comes from the caller), checks that the user may
// still open the report, and refuses to change anything while an admin is emulating
// someone, because the session is then that person's.

export type ReportViewsResult = { ok: true; views: ReportViewRow[] } | { ok: false; error: string };

const NOT_FOUND = "Report not found.";
const EMULATING = "Views cannot be changed while emulating another user.";

async function userAndReport(queryId: unknown, forWrite: boolean) {
  const user = await getSessionUser();
  if (!user) return { error: "You must be signed in." } as const;
  if (forWrite && user.isEmulating) return { error: EMULATING } as const;
  if (typeof queryId !== "string" || !queryId) return { error: NOT_FOUND } as const;
  const query = await prisma.query.findUnique({
    where: { id: queryId },
    select: {
      id: true,
      publicQuery: true,
      query: true,
      districtWide: true,
      roles: { select: { role: true } },
      category: { select: { roles: { select: { role: true } } } },
    },
  });
  // An unknown report and one the user may not open look the same to the caller.
  if (!query || !userCanRunQuery(user, query)) return { error: NOT_FOUND } as const;
  return { user, queryId } as const;
}

/**
 * Save the current view under a name. A view of the same name (for this user and
 * report) is replaced. `makeDefault` also makes it the view the report opens in.
 */
export async function saveReportViewAs(input: {
  queryId: string;
  name: string;
  state: unknown;
  makeDefault?: boolean;
}): Promise<ReportViewsResult> {
  const context = await userAndReport(input.queryId, true);
  if ("error" in context) return { ok: false, error: context.error ?? NOT_FOUND };
  const { user, queryId } = context;

  const name = cleanViewName(input.name);
  if (!name) return { ok: false, error: "Give the view a name of up to 80 characters." };
  const state = parseViewState(input.state);
  if (!state) return { ok: false, error: "This view could not be read. Reload the page and try again." };
  if (viewStateSize(state) > MAX_VIEW_STATE_BYTES) return { ok: false, error: "This view is too large to save." };
  // plain JSON for the column: nothing but data survives the round trip
  const json = JSON.parse(JSON.stringify(state)) as Prisma.InputJsonObject;

  try {
    const existing = await prisma.reportView.findUnique({
      where: { userId_queryId_name: { userId: user.id, queryId, name } },
      select: { id: true },
    });
    if (!existing && (await prisma.reportView.count({ where: { userId: user.id, queryId } })) >= MAX_VIEWS_PER_REPORT) {
      return { ok: false, error: `A report can have up to ${MAX_VIEWS_PER_REPORT} saved views. Delete one first.` };
    }
    const makeDefault = input.makeDefault === true;
    await prisma.$transaction([
      ...(makeDefault ? [prisma.reportView.updateMany({ where: { userId: user.id, queryId }, data: { isDefault: false } })] : []),
      prisma.reportView.upsert({
        where: { userId_queryId_name: { userId: user.id, queryId, name } },
        create: { userId: user.id, queryId, name, state: json, isDefault: makeDefault },
        update: { state: json, ...(makeDefault ? { isDefault: true } : {}) },
      }),
    ]);
    return { ok: true, views: await getReportViews(user.id, queryId) };
  } catch (error) {
    console.error("Saving a report view failed:", error);
    return { ok: false, error: "The view could not be saved. Try again." };
  }
}

/** Make one view the report's default, or none of them when `viewId` is null. */
export async function setDefaultReportView(input: { queryId: string; viewId: string | null }): Promise<ReportViewsResult> {
  const context = await userAndReport(input.queryId, true);
  if ("error" in context) return { ok: false, error: context.error ?? NOT_FOUND };
  const { user, queryId } = context;
  try {
    await prisma.$transaction([
      prisma.reportView.updateMany({ where: { userId: user.id, queryId }, data: { isDefault: false } }),
      ...(typeof input.viewId === "string"
        ? [prisma.reportView.updateMany({ where: { id: input.viewId, userId: user.id, queryId }, data: { isDefault: true } })]
        : []),
    ]);
    return { ok: true, views: await getReportViews(user.id, queryId) };
  } catch (error) {
    console.error("Setting the default report view failed:", error);
    return { ok: false, error: "The default view could not be changed. Try again." };
  }
}

export async function deleteReportView(input: { queryId: string; viewId: string }): Promise<ReportViewsResult> {
  const context = await userAndReport(input.queryId, true);
  if ("error" in context) return { ok: false, error: context.error ?? NOT_FOUND };
  const { user, queryId } = context;
  if (typeof input.viewId !== "string") return { ok: false, error: "That view no longer exists." };
  try {
    // deleteMany with the owner in the filter: someone else's view id matches nothing
    await prisma.reportView.deleteMany({ where: { id: input.viewId, userId: user.id, queryId } });
    return { ok: true, views: await getReportViews(user.id, queryId) };
  } catch (error) {
    console.error("Deleting a report view failed:", error);
    return { ok: false, error: "The view could not be deleted. Try again." };
  }
}
