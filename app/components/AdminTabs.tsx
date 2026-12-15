"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import UserAdminGrid from "./UserAdminGrid";
import QueryAdminGrid from "./QueryAdminGrid";
import FragmentAdminGrid from "./FragmentAdminGrid";
import CategoryAdminGrid from "./CategoryAdminGrid";
import RoleAdminGrid from "./RoleAdminGrid";
import AdminSettingsPanel from "./AdminSettingsPanel";
import AuditLogPanel, { AuditEntry } from "./AuditLogPanel";
import PageAccessMatrix from "./PageAccessMatrix";
import { QueryWithCategory } from "./QueryBar";
import { Users, Database, Sparkles, Settings, Tags, ScrollText, Shield, DoorOpen } from "lucide-react";
import { Session } from "next-auth";
import type { RoleRow } from "@/lib/roles";
import { countByCategoryId } from "@/lib/reportAccess";

type AdminPermissions = {
  isSuperAdmin: boolean;
  isSiteAdmin: boolean;
  isQueryEditor: boolean;
  userSchools: string[];
};

type SettingsData = {
  currentDefaultYear: number;
  calculatedYear: number;
  onUpdateDefaultYear: (year: number, userId: string) => Promise<void>;
  /** who gets files Document Upload cannot recognise, and whether this server can send mail */
  docReview: { recipients: string[]; mailReady: boolean; from: string };
};

type AdminTabsProps = {
  users: any[];
  roles: RoleRow[];
  queries: QueryWithCategory[];
  categories: any[];
  session: Session | null;
  fragments: any[];
  fragmentCategories: any[];
  permissions?: AdminPermissions;
  settingsData?: SettingsData;
  auditEntries?: AuditEntry[];
  /** the roles in force for each gated page (super admins only) */
  pageRoles?: Record<string, string[]>;
};

const TAB_IDS = ["users", "roles", "pages", "queries", "categories", "fragments", "settings", "audit"] as const;
type TabId = (typeof TAB_IDS)[number];

// The tabs in the order shown, under three headings so seven tabs read as three jobs.
const TAB_GROUPS: { label: string; tabs: { id: TabId; label: string; icon: typeof Users }[] }[] = [
  {
    label: "People",
    tabs: [
      { id: "users", label: "Users", icon: Users },
      { id: "roles", label: "Roles", icon: Shield },
      { id: "pages", label: "Page access", icon: DoorOpen },
    ],
  },
  {
    label: "Reports",
    tabs: [
      // the id stays "queries" so existing links (?tab=queries) keep working
      { id: "queries", label: "Reports", icon: Database },
      { id: "categories", label: "Categories", icon: Tags },
    ],
  },
  {
    label: "System",
    tabs: [
      { id: "fragments", label: "AI Fragments", icon: Sparkles },
      { id: "settings", label: "Settings", icon: Settings },
      { id: "audit", label: "Audit", icon: ScrollText },
    ],
  },
];

export default function AdminTabs({
  users,
  roles,
  queries,
  categories,
  session,
  fragments,
  fragmentCategories,
  permissions,
  settingsData,
  auditEntries = [],
  pageRoles,
}: AdminTabsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // reports per category, for the Categories tab
  const reportCounts = useMemo(() => countByCategoryId(queries), [queries]);

  // Determine which tabs should be visible based on permissions
  const { isSuperAdmin = false, isSiteAdmin = false, isQueryEditor = false } = permissions || {};

  // Query and Fragment tabs require either SuperAdmin or QueryEditor permission
  const canSeeQueryTabs = isSuperAdmin || isQueryEditor;

  // Users tab is visible to SuperAdmin and SiteAdmin
  const canSeeUsersTab = isSuperAdmin || isSiteAdmin;

  // Roles, Settings and Audit tabs only visible to SuperAdmin
  const canSeeRolesTab = isSuperAdmin;
  const canSeeSettingsTab = isSuperAdmin;
  const canSeeAuditTab = isSuperAdmin;

  const visibleTabs: TabId[] = [
    canSeeUsersTab && "users",
    canSeeRolesTab && "roles",
    canSeeRolesTab && pageRoles && "pages",
    canSeeQueryTabs && "queries",
    canSeeQueryTabs && "categories",
    canSeeQueryTabs && "fragments",
    canSeeSettingsTab && "settings",
    canSeeAuditTab && "audit",
  ].filter((t): t is TabId => Boolean(t));

  const tabGroups = TAB_GROUPS.map((group) => ({ ...group, tabs: group.tabs.filter((tab) => visibleTabs.includes(tab.id)) })).filter(
    (group) => group.tabs.length > 0
  );

  // The active tab lives in the URL (?tab=) so it survives refreshes and can be linked (finding U9)
  const requested = searchParams.get("tab") as TabId | null;
  const activeTab: TabId =
    requested && visibleTabs.includes(requested) ? requested : visibleTabs[0] ?? "queries";

  const setActiveTab = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", value);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      {/* Underlined tabs on one rule, like the header's tab row; group names sit above */}
      <TabsList className="mb-6 flex h-auto w-full flex-wrap items-end justify-start gap-x-8 gap-y-2 rounded-none border-b bg-transparent p-0">
        {tabGroups.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <div className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" aria-hidden="true">
              {group.label}
            </div>
            <div className="-mb-px inline-flex items-end gap-1 text-muted-foreground">
              {group.tabs.map((tab) => (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="flex h-10 items-center gap-2 rounded-none rounded-t-md border-b-[3px] border-transparent px-3 font-semibold hover:bg-accent hover:text-accent-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </TabsTrigger>
              ))}
            </div>
          </div>
        ))}
      </TabsList>

      {canSeeUsersTab && (
        <TabsContent value="users">
          <UserAdminGrid
            dataIn={users}
            availableRoles={roles}
            availableQueries={queries}
            isSiteAdmin={isSiteAdmin && !isSuperAdmin}
          />
        </TabsContent>
      )}

      {canSeeRolesTab && (
        <TabsContent value="roles">
          <RoleAdminGrid roles={roles} />
        </TabsContent>
      )}

      {canSeeQueryTabs && (
        <TabsContent value="queries">
          <QueryAdminGrid
            dataIn={queries}
            categories={categories}
            session={session}
          />
        </TabsContent>
      )}

      {canSeeQueryTabs && (
        <TabsContent value="categories">
          <CategoryAdminGrid
            categories={categories}
            roles={roles}
            reportCounts={reportCounts}
          />
        </TabsContent>
      )}

      {canSeeQueryTabs && (
        <TabsContent value="fragments">
          <FragmentAdminGrid
            fragments={fragments}
            categories={fragmentCategories}
          />
        </TabsContent>
      )}

      {canSeeSettingsTab && settingsData && session?.user && (
        <TabsContent value="settings">
          <AdminSettingsPanel
            currentDefaultYear={settingsData.currentDefaultYear}
            calculatedYear={settingsData.calculatedYear}
            userId={(session.user as any).id}
            onUpdateDefaultYear={settingsData.onUpdateDefaultYear}
            docReview={settingsData.docReview}
          />
        </TabsContent>
      )}

      {canSeeRolesTab && pageRoles && (
        <TabsContent value="pages">
          <PageAccessMatrix roles={roles} pageRoles={pageRoles} />
        </TabsContent>
      )}

      {canSeeAuditTab && (
        <TabsContent value="audit">
          <AuditLogPanel entries={auditEntries} />
        </TabsContent>
      )}
    </Tabs>
  );
}
