import "server-only";

import prisma from "./db";

// Role name -> data scope, for building the session. The session is rebuilt on every
// request, so the whole (small) role table is read once and kept for a short while.
// An admin changing a role's scope clears it (same process); another process picks the
// change up within the minute.
const TTL_MS = 60_000;
let cached: { at: number; scopes: Map<string, string> } | null = null;

async function load(): Promise<Map<string, string>> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.scopes;
  const rows = await prisma.role.findMany({ select: { role: true, dataScope: true } });
  cached = { at: Date.now(), scopes: new Map(rows.map((row) => [row.role, row.dataScope])) };
  return cached.scopes;
}

/** The stated scope of each of these roles; a role with no row states nothing. */
export async function roleDataScopes(roles: readonly string[]): Promise<string[]> {
  const scopes = await load();
  return roles.map((role) => scopes.get(role) ?? "inherit");
}

export function clearRoleScopeCache(): void {
  cached = null;
}
