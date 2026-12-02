"use server";

/**
 * The admin "Page access" tab: which roles open each gated page. Super admins only;
 * every change is audited. Returns { ok, error } instead of throwing, because a
 * production build hides a thrown server-action message.
 */
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/authGuard";
import { recordAudit } from "@/lib/auditLog";
import { GATED_PAGES, isGatedPageKey, normalizePageRoles, resolvePageRoles } from "@/lib/pageAccess";
import { PAGE_ACCESS_KEY, clearPageAccessCache } from "@/lib/pageAccessStore";

type Result = { ok: true; roles: string[] } | { ok: false; error: string };

/** Let one role open one page, or stop it. Returns the page's roles after the change. */
export async function setPageRoleAccess(input: { pageKey: string; role: string; allowed: boolean }): Promise<Result> {
  let actor;
  try {
    actor = await requireAdmin();
  } catch {
    return { ok: false, error: "Admin access required." };
  }
  const { pageKey, role } = input ?? {};
  if (!isGatedPageKey(pageKey)) return { ok: false, error: "That page is not one that can be gated." };
  if (typeof role !== "string" || !role) return { ok: false, error: "That role does not exist." };
  const allowed = input.allowed === true;
  try {
    if (!(await prisma.role.findUnique({ where: { role }, select: { id: true } }))) {
      return { ok: false, error: "That role does not exist." };
    }
    const row = await prisma.appSetting.findUnique({ where: { key: PAGE_ACCESS_KEY }, select: { value: true } });
    let saved = {};
    try {
      saved = row ? normalizePageRoles(JSON.parse(row.value)) : {};
    } catch {
      saved = {};
    }
    const before = resolvePageRoles(saved)[pageKey];
    const next = [...new Set(allowed ? [...before, role] : before.filter((name) => name !== role))].sort();
    // every page is written out, so a later change to a default in the code does not
    // silently change a page an admin has already looked at here
    const value = JSON.stringify(normalizePageRoles({ ...resolvePageRoles(saved), [pageKey]: next }));
    await prisma.appSetting.upsert({
      where: { key: PAGE_ACCESS_KEY },
      update: { value, updatedBy: actor.id },
      create: { key: PAGE_ACCESS_KEY, value, label: "Page access by role", updatedBy: actor.id },
    });
    clearPageAccessCache();
    await recordAudit({
      actor,
      action: allowed ? "page.grantRole" : "page.revokeRole",
      entity: "AppSetting",
      entityId: pageKey,
      before: { page: GATED_PAGES.find((page) => page.key === pageKey)?.title, roles: [...before].sort() },
      after: { roles: next },
    });
    return { ok: true, roles: next };
  } catch (error) {
    console.error("Changing page access failed:", error);
    return { ok: false, error: "Access could not be changed. Try again." };
  }
}
