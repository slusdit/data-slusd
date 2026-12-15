"use client";

// Which roles can open which gated pages, as one table of checkboxes: roles down the
// side, pages across the top. Ticking a box saves straight away (setPageRoleAccess:
// super admins only, audited). Admins can always open every page, so SUPERADMIN has no
// row; a page with no box ticked is open to admins only.
import { useMemo, useState } from "react";
import FillHeight from "./FillHeight";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { setPageRoleAccess } from "@/lib/actions/pageAccess";
import { GATED_PAGES, type GatedPageKey } from "@/lib/pageAccess";
import { formatRole } from "@/lib/roles";
import GridSearchInput from "./GridSearchInput";

type MatrixRole = { id: string; role: string; label?: string | null };

type Props = {
  roles: MatrixRole[];
  /** the roles in force for each gated page */
  pageRoles: Record<string, string[]>;
};

const cellKey = (pageKey: string, role: string) => `${pageKey}:${role}`;

export default function PageAccessMatrix({ roles, pageRoles: initial }: Props) {
  const router = useRouter();
  const [pageRoles, setPageRoles] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setPageRoles(initial);
  }
  // cells being saved: shown with the new value, and not clickable until the answer is back
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState("");

  const needle = filter.trim().toLowerCase();
  const shownRoles = useMemo(
    () =>
      roles
        .filter((role) => role.role !== "SUPERADMIN")
        .filter((role) => !needle || role.role.toLowerCase().includes(needle) || (role.label ?? "").toLowerCase().includes(needle))
        .sort((a, b) => a.role.localeCompare(b.role)),
    [roles, needle]
  );

  const toggle = async (pageKey: GatedPageKey, title: string, role: MatrixRole, allowed: boolean) => {
    const key = cellKey(pageKey, role.role);
    setSaving((current) => ({ ...current, [key]: allowed }));
    try {
      const result = await setPageRoleAccess({ pageKey, role: role.role, allowed });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPageRoles((current) => ({ ...current, [pageKey]: result.roles }));
      if (result.roles.length === 0) toast.warning(`${title} is now open to admins only`);
      else toast.success(allowed ? `${role.role} can now open ${title}` : `${role.role} can no longer open ${title}`);
      router.refresh();
    } catch {
      toast.error("Access could not be changed. Try again.");
    } finally {
      setSaving((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-xl font-semibold">Page access</h2>
        <GridSearchInput value={filter} onChange={setFilter} placeholder="Search roles..." />
      </div>
      <p className="text-sm text-muted-foreground">
        A tick lets everyone with that role open the page. Changes save as you tick and reach people within a minute.
        Admins can always open every page. Reports are not pages: who can open a report is set on the Categories tab.
      </p>
      <FillHeight mode="max" min={240} fallback="max-h-[70vh]" className="overflow-auto rounded-lg border bg-card">
        <table className="border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Role access to pages</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 top-0 z-30 border-b border-r bg-muted px-3 py-2 text-left font-medium">
                Role
              </th>
              {GATED_PAGES.map((page) => (
                <th
                  key={page.key}
                  scope="col"
                  className="sticky top-0 z-20 min-w-[8rem] max-w-[11rem] border-b bg-muted px-2 py-2 text-center align-bottom font-medium"
                  title={page.description}
                >
                  <div>{page.title}</div>
                  <div className="text-xs font-normal text-muted-foreground">
                    {(pageRoles[page.key] ?? []).length === 0
                      ? "Admins only"
                      : `${pageRoles[page.key].length} ${pageRoles[page.key].length === 1 ? "role" : "roles"}`}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownRoles.map((role) => (
              <tr key={role.id} className="group">
                <th
                  scope="row"
                  className="sticky left-0 z-10 whitespace-nowrap border-b border-r bg-card px-3 py-1.5 text-left font-normal group-hover:bg-muted"
                  title={role.role}
                >
                  {formatRole(role)}
                </th>
                {GATED_PAGES.map((page) => {
                  const key = cellKey(page.key, role.role);
                  const pending = key in saving;
                  const checked = pending ? saving[key] : (pageRoles[page.key] ?? []).includes(role.role);
                  return (
                    <td key={page.key} className="border-b px-2 py-1.5 text-center group-hover:bg-muted/60">
                      <input
                        type="checkbox"
                        className="h-4 w-4 cursor-pointer accent-primary disabled:cursor-wait disabled:opacity-60"
                        checked={checked}
                        disabled={pending}
                        onChange={(event) => toggle(page.key, page.title, role, event.target.checked)}
                        aria-label={`${role.role} can open ${page.title}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
            {shownRoles.length === 0 && (
              <tr>
                <td colSpan={GATED_PAGES.length + 1} className="px-3 py-6 text-center text-muted-foreground">
                  No role matches the search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </FillHeight>
    </div>
  );
}
