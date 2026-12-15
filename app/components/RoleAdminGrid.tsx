"use client";
// Registers AG Grid Enterprise modules + licence for this grid
import "@/app/components/providers/agGridSetup";

/**
 * Admin Roles tab: the role catalogue. Super admins create data roles here
 * (board members, outside partners and other people with no Aeries account),
 * edit labels, and delete roles that nothing references. System roles are
 * read-only apart from their label and description.
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { AgGridReact, type CustomCellRendererProps } from "ag-grid-react";
import type { ColDef } from "ag-grid-community";
import { ADMIN_GRID_HEIGHT, ADMIN_STATUS_BAR } from "@/app/components/adminGrid";
import FillHeight from "@/app/components/FillHeight";
import { adminGridTheme } from "@/lib/agGridTheme";
import GridSearchInput from "./GridSearchInput";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Pencil, Trash2, Plus, Lock } from "lucide-react";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import { createRole, updateRole, deleteRole } from "@/lib/actions/roles";
import { isValidRoleName, normalizeRoleName, type RoleRow } from "@/lib/roles";
import { START_PAGE_OPTIONS } from "@/lib/navPages";
import { ROLE_DATA_SCOPES, ROLE_DATA_SCOPE_LABELS, normalizeRoleDataScope } from "@/lib/dataScope";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type RoleAdminGridProps = {
  roles: RoleRow[];
};

type FormData = {
  role: string;
  label: string;
  description: string;
  /** nav page key, or "" for home */
  startPage: string;
  /** "inherit", "school" or "classroom" */
  dataScope: string;
};

const emptyForm: FormData = { role: "", label: "", description: "", startPage: "", dataScope: "inherit" };

function usageSummary(role: RoleRow): string {
  const parts: string[] = [];
  const users = role.userCount + role.primaryUserCount;
  if (users > 0) parts.push(`${users} user${users === 1 ? "" : "s"}`);
  if (role.categoryCount > 0) parts.push(`${role.categoryCount} categor${role.categoryCount === 1 ? "y" : "ies"}`);
  if (role.queryCount > 0) parts.push(`${role.queryCount} report${role.queryCount === 1 ? "" : "s"}`);
  return parts.join(", ");
}

type RoleGridContext = { onEdit: (role: RoleRow) => void; onDelete: (role: RoleRow) => void };

function RoleNameCell({ data }: CustomCellRendererProps<RoleRow>) {
  if (!data) return null;
  return (
    <div className="flex h-full items-center gap-2 font-mono text-sm">
      {data.role}
      {data.isSystem && (
        <Badge variant="outline" className="text-xs font-sans gap-1">
          <Lock className="h-3 w-3" />
          System
        </Badge>
      )}
    </div>
  );
}

function RoleActionsCell({ data, context }: CustomCellRendererProps<RoleRow, unknown, RoleGridContext>) {
  if (!data) return null;
  const usage = usageSummary(data);
  const deletable = !data.isSystem && usage === "";
  const deleteReason = data.isSystem
    ? "System roles are used by the application and cannot be deleted"
    : usage
      ? `Still assigned to ${usage}`
      : `Delete ${data.role}`;
  return (
    <div className="flex h-full items-center gap-1">
      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => context.onEdit(data)} aria-label={`Edit ${data.role}`}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-7 p-0"
        onClick={() => context.onDelete(data)}
        disabled={!deletable}
        title={deleteReason}
        aria-label={deleteReason}
      >
        <Trash2 className={`h-4 w-4 ${deletable ? "text-destructive" : ""}`} />
      </Button>
    </div>
  );
}

const COLUMN_DEFS: ColDef<RoleRow>[] = [
  { headerName: "Role", field: "role", width: 260, filter: "agTextColumnFilter", floatingFilter: true, cellRenderer: RoleNameCell, sort: "asc" },
  { headerName: "Label", field: "label", width: 220, filter: "agTextColumnFilter", floatingFilter: true },
  {
    headerName: "Description",
    field: "description",
    flex: 1,
    minWidth: 300,
    filter: "agTextColumnFilter",
    floatingFilter: true,
    tooltipField: "description",
  },
  {
    headerName: "In use by",
    colId: "usage",
    width: 260,
    valueGetter: (params) => (params.data ? usageSummary(params.data) || "Nobody yet" : ""),
    filter: "agTextColumnFilter",
    floatingFilter: true,
  },
  {
    headerName: "Student data",
    colId: "dataScope",
    width: 190,
    valueGetter: (params) => (params.data ? ROLE_DATA_SCOPE_LABELS[normalizeRoleDataScope(params.data.dataScope)] : ""),
    cellClass: (params) => (params.data?.dataScope === "inherit" ? "text-muted-foreground" : ""),
    filter: true,
    floatingFilter: true,
  },
  { headerName: "Actions", colId: "actions", width: 110, sortable: false, filter: false, cellRenderer: RoleActionsCell },
];

const DEFAULT_COL_DEF: ColDef<RoleRow> = { resizable: true, sortable: true };

export default function RoleAdminGrid({ roles: initialRoles }: RoleAdminGridProps) {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleRow[]>(initialRoles);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<RoleRow | null>(null);
  const [deleting, setDeleting] = useState<RoleRow | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [pending, setPending] = useState(false);
  const [quickFilter, setQuickFilter] = useState("");
  const { resolvedTheme } = useTheme();

  // The page re-fetches after each change (router.refresh) so the Users and
  // Categories tabs see new roles; adopt the fresh list when it arrives.
  const [seenRoles, setSeenRoles] = useState(initialRoles);
  if (seenRoles !== initialRoles) {
    setSeenRoles(initialRoles);
    setRoles(initialRoles);
  }

  const normalizedName = useMemo(() => normalizeRoleName(form.role), [form.role]);
  const nameValid = isValidRoleName(normalizedName);
  const nameTaken = roles.some((r) => r.role === normalizedName);

  const openAdd = () => {
    setForm(emptyForm);
    setAddOpen(true);
  };

  const openEdit = (role: RoleRow) => {
    setForm({ role: role.role, label: role.label, description: role.description ?? "", startPage: role.startPage ?? "", dataScope: role.dataScope });
    setEditing(role);
  };

  const gridContext: RoleGridContext = { onEdit: openEdit, onDelete: setDeleting };

  const handleCreate = async () => {
    if (!nameValid || nameTaken) return;
    setPending(true);
    try {
      const result = await createRole({ role: normalizedName, label: form.label, description: form.description });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setRoles((prev) => [...prev, result.role].sort((a, b) => a.role.localeCompare(b.role)));
      toast.success(`Role ${result.role.role} created. It can now be assigned on the Users tab.`);
      setAddOpen(false);
      router.refresh();
    } catch (error) {
      console.error(error);
      toast.error("Failed to create role");
    } finally {
      setPending(false);
    }
  };

  const handleUpdate = async () => {
    if (!editing) return;
    setPending(true);
    try {
      const result = await updateRole({
        id: editing.id,
        label: form.label,
        description: form.description,
        startPage: form.startPage || null,
        dataScope: form.dataScope,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setRoles((prev) => prev.map((r) => (r.id === result.role.id ? result.role : r)));
      toast.success("Role updated");
      setEditing(null);
      router.refresh();
    } catch (error) {
      console.error(error);
      toast.error("Failed to update role");
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setPending(true);
    try {
      const result = await deleteRole(deleting.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setRoles((prev) => prev.filter((r) => r.id !== deleting.id));
      toast.success(`Role ${deleting.role} deleted`);
      setDeleting(null);
      router.refresh();
    } catch (error) {
      console.error(error);
      toast.error("Failed to delete role");
    } finally {
      setPending(false);
    }
  };

  const labelAndDescriptionFields = (
    <>
      <div className="space-y-2">
        <Label htmlFor="role-label">Label</Label>
        <Input
          id="role-label"
          value={form.label}
          onChange={(e) => setForm({ ...form, label: e.target.value })}
          placeholder="e.g. Board Member"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="role-description">Description</Label>
        <Textarea
          id="role-description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Who holds this role and what it unlocks"
          rows={3}
        />
      </div>
    </>
  );

  const dataScopeField = (
    <div className="space-y-2">
      <Label htmlFor="role-data-scope">Student data</Label>
      <Select value={form.dataScope} onValueChange={(value) => setForm({ ...form, dataScope: value })}>
        <SelectTrigger id="role-data-scope">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ROLE_DATA_SCOPES.map((scope) => (
            <SelectItem key={scope} value={scope}>
              {ROLE_DATA_SCOPE_LABELS[scope]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Own students only: people with this role see just the students rostered in their classes and on their
        caseload. Whole school: every student at their schools. No effect: the role says nothing (use it for feature
        roles). A person gets the widest setting among their roles; with none set they see their whole school.
      </p>
    </div>
  );

  // Edit only: a new role has nobody in it yet
  const startPageField = (
    <div className="space-y-2">
      <Label htmlFor="role-start-page">Start page</Label>
      <Select value={form.startPage || "home"} onValueChange={(value) => setForm({ ...form, startPage: value === "home" ? "" : value })}>
        <SelectTrigger id="role-start-page">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="home">Home</SelectItem>
          {START_PAGE_OPTIONS.map((page) => (
            <SelectItem key={page.key} value={page.key}>
              {page.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Opens first for people whose primary role is this one, unless they chose their own start page or cannot open
        this page.
      </p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-4">
        <div>
          <h2 className="text-xl font-semibold">Roles ({roles.length})</h2>
          <p className="text-sm text-muted-foreground">
            Roles gate report categories and are assigned to people on the Users tab. Create a role here for
            anyone who has no Aeries account, such as board members.
          </p>
        </div>
        <GridSearchInput value={quickFilter} onChange={setQuickFilter} placeholder="Search roles..." />
        <Button onClick={openAdd}>
          <Plus className="h-4 w-4 mr-2" />
          Add Role
        </Button>
      </div>

      <FillHeight fallback={ADMIN_GRID_HEIGHT} gap={28} className="w-full">
        <AgGridReact<RoleRow>
          rowData={roles}
          columnDefs={COLUMN_DEFS}
          defaultColDef={DEFAULT_COL_DEF}
          context={gridContext}
          theme={adminGridTheme(resolvedTheme)}
          quickFilterText={quickFilter}
          animateRows={true}
          getRowId={(params) => params.data.id}
          statusBar={ADMIN_STATUS_BAR}
          overlayNoRowsTemplate="No roles yet."
        />
      </FillHeight>

      {/* Add */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Role</DialogTitle>
            <DialogDescription>
              The role name is the identifier stored on users and categories. It cannot be changed later.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role-name">Role name</Label>
              <Input
                id="role-name"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder="e.g. BOARDMEMBER"
                autoCapitalize="characters"
                className="font-mono"
              />
              {form.role && normalizedName !== form.role && (
                <p className="text-xs text-muted-foreground">
                  Will be saved as <span className="font-mono">{normalizedName}</span>
                </p>
              )}
              {form.role && !nameValid && (
                <p className="text-xs text-destructive">
                  Use 2 to 40 upper-case letters, digits or underscores, starting with a letter.
                </p>
              )}
              {nameValid && nameTaken && (
                <p className="text-xs text-destructive">A role named {normalizedName} already exists.</p>
              )}
            </div>
            {labelAndDescriptionFields}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={pending || !nameValid || nameTaken}>
              {pending ? "Creating..." : "Create Role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Role</DialogTitle>
            <DialogDescription>
              <span className="font-mono">{editing?.role}</span>
              {editing?.isSystem && " is a system role: only its label, description and start page can change."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {labelAndDescriptionFields}
            {startPageField}
            {dataScopeField}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={handleUpdate} disabled={pending}>
              {pending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete role"
        description={
          <>
            This removes the role <strong>{deleting?.role}</strong>
            {deleting?.label && deleting.label !== deleting.role ? ` (${deleting.label})` : ""} from the catalogue.
            Nothing is assigned to it, so no one loses access.
          </>
        }
        pending={pending}
        onConfirm={handleDelete}
      />
    </div>
  );
}
