// Which roles may open each gated page. Pure (no session, database or Next imports), so
// the rule is unit-tested and usable from client components.
//
// Each page has default roles, written here. A super admin can change them on the admin
// "Page access" tab; the saved choice (AppSetting "pageAccess", lib/pageAccessStore.ts)
// rides on the session as `user.pageRoles` and replaces the default for that page.
// Admins (the admin flag or SUPERADMIN) can always open every page, so nobody can lock
// the administrators out. A page with no roles is open to admins only.
//
// Some pages add a rule of their own on top (a classroom-level user never opens grade
// distribution or the query builders): those stay where they were, in the page's gate.

export const GATED_PAGES = [
  {
    key: "gradedistribution",
    title: "Grade Distribution",
    description: "A to F grades by school, teacher and course",
    defaultRoles: ["GRADEDISTRIBUTION", "PRINCIPAL"],
  },
  {
    key: "interventions",
    title: "Interventions",
    description: "Students with F grades, referrals, suspensions and intervention records",
    defaultRoles: ["INTERVENTIONS"],
  },
  { key: "assessment", title: "Assessment", description: "Assessment tools", defaultRoles: ["ASSESSMENT"] },
  { key: "iep-upload", title: "IEP Upload", description: "Upload IEP documents", defaultRoles: ["SPED", "IEPUPLOAD"] },
  { key: "rfep-upload", title: "RFEP Upload", description: "Upload reclassification documents", defaultRoles: ["RFEPUPLOAD"] },
  {
    key: "doc-upload",
    title: "Document Upload",
    description: "File any student document type in Aeries (IEP, reclassification, RFEP monitoring)",
    // nobody but admins until roles are chosen on the Page access tab
    defaultRoles: [],
  },
  {
    key: "ai-query",
    title: "AI and Custom Query",
    description: "The AI query builder and the custom query builder",
    defaultRoles: ["AIQUERY"],
  },
] as const;

export type GatedPageKey = (typeof GATED_PAGES)[number]["key"];
export type PageRoles = Record<string, string[]>;

const KEYS = new Set<string>(GATED_PAGES.map((page) => page.key));
export const isGatedPageKey = (key: unknown): key is GatedPageKey => typeof key === "string" && KEYS.has(key);

const ROLE_NAME = /^[A-Z][A-Z0-9_]{1,39}$/;

/**
 * The saved setting as it may be trusted: known pages only, each with a list of role
 * names, once each. A page that is missing is simply not overridden.
 */
export function normalizePageRoles(value: unknown): PageRoles {
  const result: PageRoles = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  for (const [key, roles] of Object.entries(value as Record<string, unknown>)) {
    if (!isGatedPageKey(key) || !Array.isArray(roles)) continue;
    result[key] = [...new Set(roles.filter((role): role is string => typeof role === "string" && ROLE_NAME.test(role)))].sort();
  }
  return result;
}

/** Every gated page with the roles in force: the saved choice, else the default. */
export function resolvePageRoles(saved: PageRoles | null | undefined): Record<GatedPageKey, string[]> {
  const result = {} as Record<GatedPageKey, string[]>;
  for (const page of GATED_PAGES) result[page.key] = saved?.[page.key] ?? [...page.defaultRoles];
  return result;
}

type PageUser =
  | { admin?: boolean | null; roles?: readonly string[] | null; pageRoles?: Record<string, readonly string[]> | null }
  | null
  | undefined;

/** The roles that open a page for this session. */
export function pageRolesFor(user: PageUser, key: GatedPageKey): readonly string[] {
  return user?.pageRoles?.[key] ?? GATED_PAGES.find((page) => page.key === key)!.defaultRoles;
}

/** Whether the user holds a role that opens the page. Admins always do. */
export function userCanOpenPage(user: PageUser, key: GatedPageKey): boolean {
  if (!user) return false;
  const roles = user.roles ?? [];
  if (Boolean(user.admin) || roles.includes("SUPERADMIN")) return true;
  const allowed = pageRolesFor(user, key);
  return roles.some((role) => allowed.includes(role));
}
