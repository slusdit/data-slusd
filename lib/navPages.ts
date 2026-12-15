// The site's pages other than reports, and who may open each.
//
// Used to list pages in the command palette. Each rule mirrors the gate on the page
// itself (its layout.tsx or page.tsx), which stays the real check: listing a page here
// never grants access to it.
import { userCanAccessAI, userCanUploadIep, type AuthzUser } from "./authorization";
import { userIsClassroomScoped } from "./dataScope";
import { userCanUploadDocuments } from "./docUpload";
import { userCanOpenPage } from "./pageAccess";

export type NavPage = {
  key: string;
  href: string;
  title: string;
  description: string;
  /** extra words to match in search */
  keywords?: string[];
};

const hasAnyRole = (user: AuthzUser, roles: string[]) => (user?.roles ?? []).some((role) => roles.includes(role));

const PAGES: (NavPage & { allowed: (user: AuthzUser) => boolean })[] = [
  { key: "home", href: "/", title: "Home", description: "Your favourite reports", keywords: ["dashboard"], allowed: () => true },
  {
    key: "reports",
    href: "/reports",
    title: "Reports",
    description: "Every report you can open, by category",
    keywords: ["categories", "browse", "all reports"],
    // app/reports/page.tsx lists only the reports the user's roles allow
    allowed: () => true,
  },
  {
    key: "gradedistribution",
    href: "/gradedistribution",
    title: "Grade Distribution",
    description: "A to F grades by school, teacher and course",
    keywords: ["grades", "marks", "teachers"],
    // app/gradedistribution/layout.tsx
    allowed: (user) => !userIsClassroomScoped(user) && userCanOpenPage(user, "gradedistribution"),
  },
  {
    key: "interventions",
    href: "/interventions",
    title: "Interventions",
    description: "Student intervention tracking",
    // app/interventions/layout.tsx
    allowed: (user) => userCanOpenPage(user, "interventions"),
  },
  {
    key: "assessment",
    href: "/assessment",
    title: "Assessment",
    description: "Assessment tools",
    keywords: ["tests"],
    // app/assessment/layout.tsx
    allowed: (user) => userCanOpenPage(user, "assessment"),
  },
  {
    key: "doc-upload",
    href: "/documents/upload",
    title: "Document Upload",
    description: "File IEP, reclassification and RFEP monitoring documents in Aeries",
    keywords: ["iep", "rfep", "reclassification", "pdf", "sped", "el"],
    // app/documents/upload/page.tsx
    allowed: userCanUploadDocuments,
  },
  {
    key: "iep-upload",
    href: "/sped/uploadIEP",
    title: "IEP Upload",
    description: "Upload IEP documents",
    keywords: ["sped", "special education"],
    allowed: userCanUploadIep,
  },
  {
    key: "ai-query",
    href: "/ai-query",
    title: "AI Query Builder",
    description: "Ask questions in plain English",
    keywords: ["sql"],
    allowed: userCanAccessAI,
  },
  {
    key: "admin",
    href: "/admin",
    title: "Admin",
    description: "Users, roles, reports and settings",
    keywords: ["users", "roles", "audit"],
    // app/components/UserMenu.tsx; lib/adminCheck decides what each tab shows
    allowed: (user) => Boolean(user?.admin) || hasAnyRole(user, ["SUPERADMIN", "SITEADMIN", "PRINCIPAL"]),
  },
  { key: "profile", href: "/profile", title: "Profile", description: "Your account, roles and schools", allowed: () => true },
];

/** Every page a role's start page can be set to (admin Roles tab): key and title only. */
export const START_PAGE_OPTIONS: { key: string; title: string }[] = PAGES.filter((page) => page.key !== "home").map(
  ({ key, title }) => ({ key, title })
);

/** Pages the user may open, in menu order, as plain data safe to send to the browser. */
export function navPagesFor(user: AuthzUser): NavPage[] {
  if (!user) return [];
  return PAGES.filter((page) => page.allowed(user)).map(({ key, href, title, description, keywords }) => ({
    key,
    href,
    title,
    description,
    keywords,
  }));
}

export function searchNavPages(pages: readonly NavPage[], query: string): NavPage[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...pages];
  return pages.filter((page) =>
    [page.title, page.description, ...(page.keywords ?? [])].some((text) => text.toLowerCase().includes(q))
  );
}
