"use client";

// Which roles can open which report categories, as one table of checkboxes: roles down
// the side, categories across the top. Ticking a box saves straight away
// (setCategoryRoleAccess: query editors only, audited).
//
// A category with no box ticked is open to every signed-in user. That is the rule the
// app enforces (lib/authorization-scope), so the table says so in its own row rather
// than leaving an empty column to be read as "nobody".
import { useMemo, useState } from "react";
import FillHeight from "./FillHeight";
import { toast } from "sonner";
import { TriangleAlert } from "lucide-react";
import { setCategoryRoleAccess } from "@/lib/actions/adminAccess";
import { formatRole } from "@/lib/roles";

type MatrixRole = { id: string; role: string; label?: string | null };
type MatrixCategory = { id: string; label: string; roles: { id: string; role: string }[] };

type Props = {
  categories: MatrixCategory[];
  roles: MatrixRole[];
  /** how many reports each category holds, by category id */
  reportCounts?: Record<string, number>;
  /** the category's roles after a saved change */
  onCategoryRolesChange: (categoryId: string, roles: MatrixRole[]) => void;
  /** only the roles and categories whose name contains this text are shown */
  filter?: string;
};

const cellKey = (categoryId: string, roleId: string) => `${categoryId}:${roleId}`;

export default function CategoryAccessMatrix({ categories, roles, reportCounts = {}, onCategoryRolesChange, filter = "" }: Props) {
  // cells being saved: shown with the new value, and not clickable until the answer is back
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  const needle = filter.trim().toLowerCase();
  const sortedRoles = useMemo(() => [...roles].sort((a, b) => a.role.localeCompare(b.role)), [roles]);
  // a search that names a category narrows the columns; one that names a role narrows the rows
  const matchedCategories = needle ? categories.filter((category) => category.label.toLowerCase().includes(needle)) : categories;
  const matchedRoles = needle
    ? sortedRoles.filter((role) => role.role.toLowerCase().includes(needle) || (role.label ?? "").toLowerCase().includes(needle))
    : sortedRoles;
  const shownCategories = needle && matchedCategories.length === 0 ? categories : matchedCategories;
  const shownRoles = needle && matchedRoles.length === 0 ? sortedRoles : matchedRoles;
  const nothingMatches = needle !== "" && matchedCategories.length === 0 && matchedRoles.length === 0;

  const toggle = async (category: MatrixCategory, role: MatrixRole, allowed: boolean) => {
    const key = cellKey(category.id, role.id);
    setSaving((current) => ({ ...current, [key]: allowed }));
    try {
      const result = await setCategoryRoleAccess({ categoryId: category.id, roleId: role.id, allowed });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onCategoryRolesChange(category.id, result.roles);
      if (result.roles.length === 0) {
        toast.warning(`${category.label} is now open to every signed-in user`);
      } else {
        toast.success(allowed ? `${role.role} can now open ${category.label}` : `${role.role} can no longer open ${category.label}`);
      }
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

  if (categories.length === 0 || roles.length === 0) {
    return (
      <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
        {categories.length === 0 ? "No categories yet." : "No roles yet."}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        A tick lets everyone with that role open the category&apos;s reports. Changes save as you tick. Admins can always open
        everything, and a report can carry extra roles of its own (see the Reports tab).
      </p>
      {nothingMatches && <p className="text-sm text-muted-foreground">No role or category matches the search, so all are shown.</p>}
      <FillHeight mode="max" min={240} fallback="max-h-[70vh]" className="overflow-auto rounded-lg border bg-card">
        <table className="border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Role access to report categories</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 top-0 z-30 border-b border-r bg-muted px-3 py-2 text-left font-medium">
                Role
              </th>
              {shownCategories.map((category) => (
                <th
                  key={category.id}
                  scope="col"
                  className="sticky top-0 z-20 min-w-[7rem] max-w-[10rem] border-b bg-muted px-2 py-2 text-center align-bottom font-medium"
                >
                  <div className="truncate" title={category.label}>
                    {category.label}
                  </div>
                  <div className="text-xs font-normal text-muted-foreground">
                    {(reportCounts[category.id] ?? 0).toLocaleString()} {(reportCounts[category.id] ?? 0) === 1 ? "report" : "reports"}
                  </div>
                </th>
              ))}
            </tr>
            <tr>
              <th scope="row" className="sticky left-0 top-[3.25rem] z-30 border-b border-r bg-card px-3 py-1.5 text-left text-xs font-normal text-muted-foreground">
                Open to
              </th>
              {shownCategories.map((category) => (
                <td key={category.id} className="sticky top-[3.25rem] z-10 border-b bg-card px-2 py-1.5 text-center text-xs">
                  {category.roles.length === 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-50 px-2 py-0.5 font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                      Everyone
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {category.roles.length} {category.roles.length === 1 ? "role" : "roles"}
                    </span>
                  )}
                </td>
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
                {shownCategories.map((category) => {
                  const key = cellKey(category.id, role.id);
                  const pending = key in saving;
                  const checked = pending ? saving[key] : category.roles.some((r) => r.id === role.id);
                  return (
                    <td key={category.id} className="border-b px-2 py-1.5 text-center group-hover:bg-muted/60">
                      <input
                        type="checkbox"
                        className="h-4 w-4 cursor-pointer accent-primary disabled:cursor-wait disabled:opacity-60"
                        checked={checked}
                        disabled={pending}
                        onChange={(event) => toggle(category, role, event.target.checked)}
                        aria-label={`${role.role} can open ${category.label}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </FillHeight>
    </div>
  );
}
