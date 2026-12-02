"use server";

/**
 * Small, direct admin edits of "who can see what": which category a report is in and
 * which roles open a category. Each is one audited round trip, gated server-side to
 * query editors (the same people who can already make these changes through the edit
 * dialogs). They return { ok, error } instead of throwing, because a production build
 * hides a thrown server-action message.
 */
import prisma from "@/lib/db";
import { requireQueryEditor } from "@/lib/authGuard";
import { recordAudit } from "@/lib/auditLog";
import { invalidateReportCatalogue } from "@/lib/reportCatalogue";

type Failure = { ok: false; error: string };

function cleanIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids.filter((id): id is string => typeof id === "string" && id.length > 0))];
}

async function editor() {
  try {
    return await requireQueryEditor();
  } catch {
    return null;
  }
}

/**
 * Mark reports as district-wide on purpose (the same rows for everyone who may open
 * them), or take the mark away. Without it a report whose SQL has no school or student
 * placeholder runs for admins only.
 */
export async function setReportsDistrictWide(
  ids: string[],
  districtWide: boolean
): Promise<{ ok: true; updated: number } | Failure> {
  const actor = await editor();
  if (!actor) return { ok: false, error: "Query editor access required." };
  const targetIds = cleanIds(ids);
  if (targetIds.length === 0) return { ok: true, updated: 0 };
  const value = districtWide === true;
  try {
    const before = await prisma.query.findMany({
      where: { id: { in: targetIds } },
      select: { id: true, name: true, districtWide: true },
    });
    const changing = before.filter((query) => query.districtWide !== value);
    if (changing.length === 0) return { ok: true, updated: 0 };
    const result = await prisma.query.updateMany({
      where: { id: { in: changing.map((query) => query.id) } },
      data: { districtWide: value },
    });
    invalidateReportCatalogue();
    await Promise.all(
      changing.map((query) =>
        recordAudit({
          actor,
          action: value ? "query.markDistrictWide" : "query.unmarkDistrictWide",
          entity: "Query",
          entityId: query.id,
          before: { name: query.name, districtWide: query.districtWide },
          after: { districtWide: value },
        })
      )
    );
    return { ok: true, updated: result.count };
  } catch (error) {
    console.error("Changing the district-wide mark failed:", error);
    return { ok: false, error: "The reports could not be changed. Try again." };
  }
}

/** Move reports into a category, or out of every category when `categoryId` is null. */
export async function setReportsCategory(
  ids: string[],
  categoryId: string | null
): Promise<{ ok: true; updated: number } | Failure> {
  const actor = await editor();
  if (!actor) return { ok: false, error: "Query editor access required." };
  const targetIds = cleanIds(ids);
  if (targetIds.length === 0) return { ok: true, updated: 0 };
  if (categoryId !== null && (typeof categoryId !== "string" || !categoryId)) {
    return { ok: false, error: "That category does not exist." };
  }
  try {
    if (categoryId !== null) {
      const category = await prisma.queryCategory.findUnique({ where: { id: categoryId }, select: { id: true } });
      if (!category) return { ok: false, error: "That category does not exist." };
    }
    const before = await prisma.query.findMany({
      where: { id: { in: targetIds } },
      select: { id: true, name: true, categoryId: true },
    });
    const changing = before.filter((query) => query.categoryId !== categoryId);
    if (changing.length === 0) return { ok: true, updated: 0 };
    const result = await prisma.query.updateMany({
      where: { id: { in: changing.map((query) => query.id) } },
      data: { categoryId },
    });
    // a report's category decides who can see it and where it is listed
    invalidateReportCatalogue();
    await Promise.all(
      changing.map((query) =>
        recordAudit({
          actor,
          action: "query.setCategory",
          entity: "Query",
          entityId: query.id,
          before: { name: query.name, categoryId: query.categoryId },
          after: { categoryId },
        })
      )
    );
    return { ok: true, updated: result.count };
  } catch (error) {
    console.error("Moving reports to a category failed:", error);
    return { ok: false, error: "The category could not be changed. Try again." };
  }
}

/**
 * Give one role access to one category, or take it away. Returns the category's roles
 * after the change. A category left with no roles is open to every signed-in user.
 */
export async function setCategoryRoleAccess(input: {
  categoryId: string;
  roleId: string;
  allowed: boolean;
}): Promise<{ ok: true; roles: { id: string; role: string; label: string | null }[] } | Failure> {
  const actor = await editor();
  if (!actor) return { ok: false, error: "Query editor access required." };
  const { categoryId, roleId } = input ?? {};
  if (typeof categoryId !== "string" || !categoryId || typeof roleId !== "string" || !roleId) {
    return { ok: false, error: "That category or role does not exist." };
  }
  const allowed = input.allowed === true;
  try {
    const [category, role] = await Promise.all([
      prisma.queryCategory.findUnique({
        where: { id: categoryId },
        select: { id: true, label: true, roles: { select: { id: true, role: true } } },
      }),
      prisma.role.findUnique({ where: { id: roleId }, select: { id: true, role: true } }),
    ]);
    if (!category || !role) return { ok: false, error: "That category or role does not exist." };
    const updated = await prisma.queryCategory.update({
      where: { id: categoryId },
      data: { roles: allowed ? { connect: { id: roleId } } : { disconnect: { id: roleId } } },
      select: { roles: { select: { id: true, role: true, label: true } } },
    });
    invalidateReportCatalogue();
    await recordAudit({
      actor,
      action: allowed ? "category.grantRole" : "category.revokeRole",
      entity: "QueryCategory",
      entityId: categoryId,
      before: { label: category.label, roles: category.roles.map((r) => r.role).sort() },
      after: { roles: updated.roles.map((r) => r.role).sort() },
    });
    return { ok: true, roles: updated.roles };
  } catch (error) {
    console.error("Changing a category's role access failed:", error);
    return { ok: false, error: "Access could not be changed. Try again." };
  }
}

/**
 * Put the categories in the given order (first id first): each gets its place in the
 * list as its sort number. Ids left out keep their number.
 */
export async function reorderCategories(ids: string[]): Promise<{ ok: true; order: { id: string; sort: number }[] } | Failure> {
  const actor = await editor();
  if (!actor) return { ok: false, error: "Query editor access required." };
  const ordered = cleanIds(ids);
  if (ordered.length === 0) return { ok: true, order: [] };
  try {
    const before = await prisma.queryCategory.findMany({
      where: { id: { in: ordered } },
      select: { id: true, label: true, sort: true },
    });
    if (before.length !== ordered.length) return { ok: false, error: "The categories have changed. Reload the page and try again." };
    const order = ordered.map((id, index) => ({ id, sort: index + 1 }));
    await prisma.$transaction(order.map(({ id, sort }) => prisma.queryCategory.update({ where: { id }, data: { sort } })));
    // the catalogue lists categories in this order
    invalidateReportCatalogue();
    const labels = new Map(before.map((category) => [category.id, category.label]));
    await recordAudit({
      actor,
      action: "category.reorder",
      entity: "QueryCategory",
      before: [...before].sort((a, b) => a.sort - b.sort).map((category) => category.label),
      after: ordered.map((id) => labels.get(id)),
    });
    return { ok: true, order };
  } catch (error) {
    console.error("Reordering categories failed:", error);
    return { ok: false, error: "The order could not be saved. Try again." };
  }
}
