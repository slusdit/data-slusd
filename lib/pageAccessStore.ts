import "server-only";

import prisma from "./db";
import { normalizePageRoles, type PageRoles } from "./pageAccess";

// The saved page gates (AppSetting "pageAccess": JSON of page key -> role names). The
// session is rebuilt on every request, so the row is read once and kept for a short
// while. A change on the admin Page access tab clears it (same process); another process
// picks the change up within the minute.
export const PAGE_ACCESS_KEY = "pageAccess";
const TTL_MS = 60_000;
let cached: { at: number; roles: PageRoles } | null = null;

/** The saved choices only; a page that is missing uses its default (lib/pageAccess.ts). */
export async function getSavedPageRoles(): Promise<PageRoles> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.roles;
  let roles: PageRoles = {};
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: PAGE_ACCESS_KEY }, select: { value: true } });
    roles = row ? normalizePageRoles(JSON.parse(row.value)) : {};
  } catch (error) {
    // unreadable setting: fall back to the defaults written in the code
    console.error("Reading the page access setting failed:", error);
  }
  cached = { at: Date.now(), roles };
  return roles;
}

export function clearPageAccessCache(): void {
  cached = null;
}
