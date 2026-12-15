"use client";
// Registers AG Grid Enterprise modules + licence for this grid (finding P1)
import "@/app/components/providers/agGridSetup";
import { ADMIN_GRID_HEIGHT, ADMIN_STATUS_BAR } from "@/app/components/adminGrid";
import FillHeight from "@/app/components/FillHeight";

import { useRef, useState, useMemo, useCallback } from "react";
import { AgGridReact } from "ag-grid-react";
import { multiRowSelection, selectionColumnDef } from "@/lib/agGridSelection";
import { adminGridTheme } from "@/lib/agGridTheme";
import GridSearchInput from "./GridSearchInput";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { updateUser } from "@/lib/formActions";
import { deleteUser } from "@/lib/actions/adminBulk";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import { useTheme } from "next-themes";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCaseloadIds, parseCaseloadIds } from "@/lib/dataScope";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Pencil, Trash2, Download, Loader2, Eye, ChevronDown, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import MultiDropdownSelector from "./MultiDropdownSelector";
import { SITE_ADMIN_ASSIGNABLE_ROLES, formatRole } from "@/lib/roles";
import { ascText, placeholderValuesFor, tnText } from "@/lib/userPlaceholders";

type UserRole = {
  id: string;
  role: string;
  label?: string | null;
};

type UserSchool = {
  school: {
    id: number;
    name: string;
    /** school code */
    sc?: string | number;
  };
};

type User = {
  id: string;
  name: string;
  email: string;
  image?: string;
  admin: boolean;
  queryEdit: boolean;
  activeSchool: number;
  primaryRole?: string;
  lastLogin?: Date | string | null;
  userRole: UserRole[];
  UserSchool: UserSchool[];
  favorites?: any[];
  // Manual overrides
  blockedSchools?: string | null;
  addedSchools?: string | null;
  blockedRoles?: string | null;
  addedRoles?: string | null;
  /** permanent IDs of the students on this person's caseload, comma-separated */
  caseloadStudents?: string | null;
  /** the classes Aeries linked at sign-in (school code and teacher number) */
  UserClass?: Array<{ class: { sc: number; tn: number } }>;
};

/** What @@asc and @@tn are filled with for this user (lib/userPlaceholders.ts). */
function placeholdersOf(user: User) {
  return placeholderValuesFor({
    admin: user.admin,
    roles: (user.userRole ?? []).map((role) => role.role),
    schools: (user.UserSchool ?? []).flatMap((us) => (us.school?.sc != null ? [us.school.sc] : [])),
    activeSchool: user.activeSchool,
    classes: (user.UserClass ?? []).map((uc) => uc.class),
  });
}

const schoolNameOf = (user: User, sc: string | number) =>
  user.UserSchool?.find((us) => String(us.school?.sc) === String(sc))?.school?.name;

type UserAdminGridProps = {
  dataIn: User[];
  availableRoles?: UserRole[];
  availableSchools?: Array<{ id: string; name: string; sc: string }>;
  availableQueries?: Array<{ id: string; name: string }>;
  isSiteAdmin?: boolean; // If true, restricts certain admin-only actions
};

// Roles that Site Admins can assign (not superadmin-level or hand-created roles)
const siteAdminAllowedRoles: readonly string[] = SITE_ADMIN_ASSIGNABLE_ROLES;

/** The special permissions a user has, as short labels. Empty for an ordinary account. */
function permissionLabels(user: User): string[] {
  const labels: string[] = [];
  if (user.admin) labels.push("Admin");
  if (user.queryEdit) labels.push("Query edit");
  if (user.addedSchools || user.blockedSchools || user.addedRoles || user.blockedRoles) labels.push("Overrides");
  if (user.caseloadStudents) labels.push("Caseload");
  return labels;
}

export default function UserAdminGrid({
  dataIn,
  availableRoles = [],
  availableSchools = [],
  availableQueries = [],
  isSiteAdmin = false,
}: UserAdminGridProps) {
  const gridRef = useRef<AgGridReact>(null);
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const [users, setUsers] = useState(dataIn);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    admin: false,
    queryEdit: false,
    primaryRole: "USER",
    roles: [] as string[],
    schools: [] as string[],
    // Manual overrides
    blockedSchools: "",
    addedSchools: "",
    blockedRoles: "",
    addedRoles: "",
    caseloadStudents: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const caseloadCount = parseCaseloadIds(formData.caseloadStudents).length;
  const [selectedRows, setSelectedRows] = useState<User[]>([]);
  const [quickFilter, setQuickFilter] = useState("");
  const [emulatingUserId, setEmulatingUserId] = useState<string | null>(null);

  const myTheme = adminGridTheme(resolvedTheme);

  // Role catalogue from the Role table (admin page). Falls back to the roles
  // seen on the users themselves if none was passed.
  const rolesList = useMemo(() => {
    if (availableRoles.length > 0) return availableRoles;
    const uniqueRoles = new Set<string>(["USER"]);
    dataIn.forEach(user => {
      user.userRole?.forEach(role => uniqueRoles.add(role.role));
    });
    return Array.from(uniqueRoles).map(role => ({ id: role, role }));
  }, [availableRoles, dataIn]);

  const primaryRoleOptions = useMemo(
    () => rolesList.map(r => r.role).sort((a, b) => a.localeCompare(b)),
    [rolesList]
  );
  const roleDisplay = useCallback(
    (name: string) => formatRole(rolesList.find(r => r.role === name) ?? { role: name }),
    [rolesList]
  );

  // Get schools list
  const schoolsList = useMemo(() => {
    if (availableSchools.length > 0) return availableSchools;
    const uniqueSchools = new Map<string, { id: string; name: string; sc: string }>();
    dataIn.forEach(user => {
      user.UserSchool?.forEach(us => {
        if (us.school) {
          uniqueSchools.set(String(us.school.id), {
            id: String(us.school.id),
            name: us.school.name,
            sc: String(us.school.id),
          });
        }
      });
    });
    return Array.from(uniqueSchools.values());
  }, [availableSchools, dataIn]);

  const columnDefs = useMemo(
    () => [
      {
        headerName: "Name",
        field: "name",
        flex: 1,
        minWidth: 150,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        sortable: true,
        cellRenderer: (params: any) =>
          params.data ? (
            <button
              type="button"
              onClick={() => handleEdit(params.data)}
              className="text-left font-medium hover:underline focus-visible:underline outline-hidden"
              title={`Edit ${params.value}`}
            >
              {params.value}
            </button>
          ) : null,
      },
      {
        headerName: "Email",
        field: "email",
        flex: 1,
        minWidth: 200,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        sortable: true,
        cellRenderer: (params: any) => (
          <a
            href={`mailto:${params.value}`}
            className="text-primary hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {params.value}
          </a>
        ),
      },
      {
        headerName: "Primary Role",
        field: "primaryRole",
        width: 140,
        filter: true,
        floatingFilter: true,
        sortable: true,
      },
      {
        headerName: "Roles",
        field: "userRole",
        width: 200,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        valueGetter: (params: any) => {
          if (!params.data?.userRole) return "";
          return params.data.userRole.map((r: UserRole) => r.role).join(", ");
        },
        cellRenderer: (params: any) => {
          const roles = params.data?.userRole || [];
          if (roles.length === 0) return <span className="text-muted-foreground">None</span>;
          if (roles.length <= 2) return roles.map((r: UserRole) => r.role).join(", ");
          return (
            <div className="flex items-center gap-1">
              <span>{roles.slice(0, 2).map((r: UserRole) => r.role).join(", ")}</span>
              <span className="bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 text-xs px-2 py-0.5 rounded-full">
                +{roles.length - 2}
              </span>
            </div>
          );
        },
      },
      {
        headerName: "Schools",
        field: "UserSchool",
        width: 180,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        valueGetter: (params: any) => {
          if (!params.data?.UserSchool) return "";
          return params.data.UserSchool.map((us: UserSchool) => us.school?.name).join(", ");
        },
        cellRenderer: (params: any) => {
          const schools = params.data?.UserSchool || [];
          if (schools.length === 0) return <span className="text-muted-foreground">None</span>;
          if (schools.length === 1) return schools[0].school?.name;
          return (
            <div className="flex items-center gap-1">
              <span className="truncate">{schools[0].school?.name}</span>
              <span className="bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200 text-xs px-2 py-0.5 rounded-full">
                +{schools.length - 1}
              </span>
            </div>
          );
        },
      },
      {
        headerName: "Active school (@@asc)",
        colId: "asc",
        width: 190,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        sortable: true,
        headerTooltip: "What @@asc is filled with in a report for this user: the school chosen in their header, limited to their own schools",
        valueGetter: (params: any) => (params.data ? ascText(placeholdersOf(params.data)) : ""),
        tooltipValueGetter: (params: any) => {
          if (!params.data) return "";
          const { asc } = placeholdersOf(params.data);
          if (asc === null) return "Every school in the district";
          if (asc.length === 0) return "No school: reports limited by @@asc return nothing";
          return asc.map((sc) => `${sc} ${schoolNameOf(params.data, sc) ?? ""}`.trim()).join(", ");
        },
        cellRenderer: (params: any) => {
          if (!params.data) return null;
          const { asc } = placeholdersOf(params.data);
          if (asc === null || asc.length === 0) return <span className="text-muted-foreground">{params.value}</span>;
          if (asc.length === 1) {
            const name = schoolNameOf(params.data, asc[0]);
            return (
              <span>
                <span className="font-mono">{asc[0]}</span>
                {name && <span className="text-muted-foreground"> {name}</span>}
              </span>
            );
          }
          return <span className="font-mono">{params.value}</span>;
        },
      },
      {
        headerName: "Teacher no. (@@tn)",
        colId: "tn",
        width: 170,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        sortable: true,
        headerTooltip: "What @@tn is filled with in a report for this user: their teacher numbers from the classes Aeries linked at sign-in",
        valueGetter: (params: any) => (params.data ? tnText(placeholdersOf(params.data)) : ""),
        tooltipValueGetter: (params: any) => {
          if (!params.data) return "";
          const { classes } = placeholdersOf(params.data);
          if (classes.length === 0) return "No class linked from Aeries: a teacher sees nothing in reports limited by @@tn";
          return classes.map((key) => `teacher ${key.tn} at school ${key.sc}`).join(", ");
        },
        cellRenderer: (params: any) =>
          params.value ? <span className="font-mono">{params.value}</span> : <span className="text-muted-foreground">None</span>,
      },
      {
        headerName: "Permissions",
        colId: "permissions",
        width: 230,
        filter: "agTextColumnFilter",
        floatingFilter: true,
        sortable: true,
        // text for search, filtering, sorting and the CSV export
        valueGetter: (params: any) => (params.data ? permissionLabels(params.data).join(", ") : ""),
        cellRenderer: (params: any) => {
          if (!params.data) return null;
          const labels = permissionLabels(params.data);
          if (labels.length === 0) return <span className="text-muted-foreground">Standard</span>;
          return (
            <div className="flex h-full items-center gap-1 overflow-hidden">
              {labels.map((label) => (
                <Badge key={label} variant={label === "Overrides" ? "outline" : "secondary"} className="text-xs shrink-0">
                  {label}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        headerName: "Last Login",
        field: "lastLogin",
        width: 150,
        filter: true,
        floatingFilter: true,
        sortable: true,
        valueFormatter: (params: any) => {
          if (!params.value) return "Never";
          const date = new Date(params.value);
          return date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
          });
        },
        cellRenderer: (params: any) => {
          if (!params.value) {
            return <span className="text-muted-foreground">Never</span>;
          }
          const date = new Date(params.value);
          return (
            <span title={date.toLocaleString()}>
              {date.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          );
        },
      },
      {
        headerName: "Actions",
        width: 130,
        pinned: "right" as const,
        sortable: false,
        resizable: false,
        cellRenderer: (params: any) => (
          <div className="flex gap-1 items-center h-full">
            {!isSiteAdmin && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleEmulate(params.data)}
                className="h-7 w-7 p-0 text-primary hover:text-primary/80"
                title={`View as ${params.data.name}`}
                disabled={emulatingUserId === params.data.id}
              >
                {emulatingUserId === params.data.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleEdit(params.data)}
              className="h-7 w-7 p-0"
              title="Edit user"
              aria-label="Edit user"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDelete(params.data)}
              className="h-7 w-7 p-0 text-destructive hover:text-destructive/80"
              title="Delete user"
              aria-label="Delete user"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ),
      },
    ],
    [isSiteAdmin, emulatingUserId]
  );

  const defaultColDef = useMemo(
    () => ({
      resizable: true,
    }),
    []
  );

  const handleEdit = (user: User) => {
    setSelectedUser(user);
    setFormData({
      name: user.name || "",
      email: user.email || "",
      admin: user.admin || false,
      queryEdit: user.queryEdit || false,
      primaryRole: user.primaryRole || "USER",
      roles: user.userRole?.map(r => r.role) || [],
      schools: user.UserSchool?.map(us => us.school?.name).filter(Boolean) || [],
      // Manual overrides
      blockedSchools: user.blockedSchools || "",
      addedSchools: user.addedSchools || "",
      blockedRoles: user.blockedRoles || "",
      addedRoles: user.addedRoles || "",
      caseloadStudents: user.caseloadStudents || "",
    });
    setIsEditDialogOpen(true);
  };

  const handleDelete = (user: User) => {
    setUserToDelete(user);
  };

  // Deletion is a single audited server action behind a typed confirmation (finding U8)
  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeleting(true);
    try {
      const result = await deleteUser(userToDelete.id);
      if (!result.deleted) {
        toast.error(result.error ?? "Failed to delete user");
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
      toast.success(`Deleted ${userToDelete.name}`);
      setUserToDelete(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete user");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEmulate = async (user: User) => {
    if (isSiteAdmin) {
      toast.error("Site admins cannot emulate users");
      return;
    }

    setEmulatingUserId(user.id);
    try {
      const response = await fetch("/api/admin/emulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to emulate user");
      }

      toast.success(`Now viewing as ${user.name}`);
      // Redirect to home page to see the emulated view
      router.push("/");
      router.refresh();
    } catch (error: any) {
      toast.error(error.message || "Failed to emulate user");
    } finally {
      setEmulatingUserId(null);
    }
  };

  const handleSaveEdit = async () => {
    if (!selectedUser) return;

    setIsLoading(true);
    try {
      // Find role IDs from role names
      const roleIds = formData.roles.map(roleName => {
        const role = rolesList.find(r => r.role === roleName);
        return role?.id;
      }).filter(Boolean);

      // Find school IDs from school names
      const schoolIds = formData.schools.map(schoolName => {
        const school = schoolsList.find(s => s.name === schoolName);
        return school?.id;
      }).filter(Boolean);

      // Update user with all fields
      await updateUser({
        id: selectedUser.id,
        name: formData.name,
        admin: formData.admin,
        queryEdit: formData.queryEdit,
        primaryRole: formData.primaryRole,
        userRoleIds: roleIds,
        schoolIds: schoolIds,
        // Manual overrides
        blockedSchools: formData.blockedSchools || null,
        addedSchools: formData.addedSchools || null,
        blockedRoles: formData.blockedRoles || null,
        addedRoles: formData.addedRoles || null,
        // site admins do not see the field, so they must not clear it
        ...(isSiteAdmin ? {} : { caseloadStudents: formatCaseloadIds(formData.caseloadStudents) }),
      }, "User");

      // Update local state
      setUsers(prev =>
        prev.map(u => {
          if (u.id === selectedUser.id) {
            return {
              ...u,
              name: formData.name,
              admin: formData.admin,
              queryEdit: formData.queryEdit,
              primaryRole: formData.primaryRole,
              userRole: formData.roles.map(role => {
                const r = rolesList.find(rl => rl.role === role);
                return { id: r?.id || role, role };
              }),
              UserSchool: formData.schools.map(schoolName => {
                const school = schoolsList.find(s => s.name === schoolName);
                return {
                  school: {
                    id: parseInt(school?.id || "0"),
                    name: schoolName,
                  },
                };
              }),
              // Manual overrides
              blockedSchools: formData.blockedSchools || null,
              addedSchools: formData.addedSchools || null,
              blockedRoles: formData.blockedRoles || null,
              addedRoles: formData.addedRoles || null,
              ...(isSiteAdmin ? {} : { caseloadStudents: formatCaseloadIds(formData.caseloadStudents) }),
            };
          }
          return u;
        })
      );

      setIsEditDialogOpen(false);
      setSelectedUser(null);
      toast.success("User updated successfully");
    } catch (error: any) {
      toast.error(error.message || "Failed to update user");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const onSelectionChanged = useCallback(() => {
    if (gridRef.current?.api) {
      const selected = gridRef.current.api.getSelectedRows();
      setSelectedRows(selected);
    }
  }, []);

  const handleBulkSetAdmin = async (value: boolean) => {
    if (selectedRows.length === 0) return;

    setIsLoading(true);
    try {
      for (const user of selectedRows) {
        await updateUser({ id: user.id, admin: value }, "admin");
      }
      setUsers(prev =>
        prev.map(u => {
          if (selectedRows.find(s => s.id === u.id)) {
            return { ...u, admin: value };
          }
          return u;
        })
      );
      toast.success(`Updated ${selectedRows.length} users`);
      gridRef.current?.api?.deselectAll();
    } catch (error) {
      toast.error("Failed to update some users");
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkSetQueryEdit = async (value: boolean) => {
    if (selectedRows.length === 0) return;

    setIsLoading(true);
    try {
      for (const user of selectedRows) {
        await updateUser({ id: user.id, queryEdit: value }, "queryEdit");
      }
      setUsers(prev =>
        prev.map(u => {
          if (selectedRows.find(s => s.id === u.id)) {
            return { ...u, queryEdit: value };
          }
          return u;
        })
      );
      toast.success(`Updated ${selectedRows.length} users`);
      gridRef.current?.api?.deselectAll();
    } catch (error) {
      toast.error("Failed to update some users");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportCsv = useCallback(() => {
    if (gridRef.current?.api) {
      gridRef.current.api.exportDataAsCsv({
        fileName: `users_export_${new Date().toISOString().split("T")[0]}.csv`,
      });
    }
  }, []);

  // Filter role items based on whether user is a site admin
  const roleItems = rolesList
    .filter(role => !isSiteAdmin || siteAdminAllowedRoles.includes(role.role))
    .map(role => ({
      id: role.role,
      label: formatRole(role),
    }));

  // Filter primary role options for site admins
  const filteredPrimaryRoleOptions = isSiteAdmin
    ? primaryRoleOptions.filter(role => siteAdminAllowedRoles.includes(role))
    : primaryRoleOptions;

  // "Extra schools" stores school codes (User.addedSchools), so its items are keyed by code
  const extraSchoolItems = availableSchools.map((school) => ({ id: String(school.sc), label: `${school.name} (${school.sc})` }));
  const extraSchoolValues = formData.addedSchools.split(",").map((code) => code.trim()).filter(Boolean);

  const schoolItems = schoolsList.map(school => ({
    id: school.name,
    label: school.name,
  }));

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-semibold">Users ({users.length})</h2>
          {selectedRows.length > 0 && (
            <span className="text-sm text-muted-foreground bg-muted px-2 py-1 rounded-sm">
              {selectedRows.length} selected
            </span>
          )}
        </div>
        <GridSearchInput value={quickFilter} onChange={setQuickFilter} placeholder="Search users..." />
        <div className="flex gap-2">
          {selectedRows.length > 0 && (
            <>
              {/* Site Admins cannot grant/revoke admin or query edit permissions */}
              {!isSiteAdmin && (
                <>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" disabled={isLoading}>
                        {isLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                        Permissions
                        <ChevronDown className="h-3.5 w-3.5 ml-1.5 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleBulkSetAdmin(true)}>Grant Admin</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleBulkSetAdmin(false)}>Revoke Admin</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => handleBulkSetQueryEdit(true)}>Grant Query Edit</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleBulkSetQueryEdit(false)}>Revoke Query Edit</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <div className="w-px h-6 bg-border mx-1 self-center" />
                </>
              )}
            </>
          )}
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      <FillHeight fallback={ADMIN_GRID_HEIGHT} gap={28} className="w-full">
        <AgGridReact
          ref={gridRef}
          rowData={users}
          columnDefs={columnDefs}
          defaultColDef={defaultColDef}
          theme={myTheme}
          quickFilterText={quickFilter}
          animateRows={true}
          rowSelection={multiRowSelection("filtered")}

          selectionColumnDef={selectionColumnDef}
          onSelectionChanged={onSelectionChanged}
          getRowId={(params) => params.data.id}
          statusBar={ADMIN_STATUS_BAR}
        />
      </FillHeight>

      <ConfirmDeleteDialog
        open={!!userToDelete}
        onOpenChange={(open) => !open && setUserToDelete(null)}
        title="Delete user"
        description={
          <>
            This permanently removes <strong>{userToDelete?.name}</strong> ({userToDelete?.email}) together with
            their sign-in, role, school and class links. They can sign in again later and will be re-created
            from Aeries.
          </>
        }
        confirmText={userToDelete?.email ?? ""}
        pending={isDeleting}
        onConfirm={confirmDeleteUser}
      />

      {/* Edit panel */}
      <Sheet open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{selectedUser?.name || "Edit user"}</SheetTitle>
            <SheetDescription>{selectedUser?.email}. Changes apply when you save.</SheetDescription>
          </SheetHeader>

          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  value={formData.email}
                  disabled
                  className="bg-muted"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="primaryRole">Primary Role</Label>
                <Select
                  value={formData.primaryRole}
                  onValueChange={(value) => setFormData({ ...formData, primaryRole: value })}
                  disabled={isSiteAdmin && !siteAdminAllowedRoles.includes(formData.primaryRole)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredPrimaryRoleOptions.map((role) => (
                      <SelectItem key={role} value={role}>
                        {roleDisplay(role)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isSiteAdmin && !siteAdminAllowedRoles.includes(formData.primaryRole) && (
                  <p className="text-xs text-muted-foreground">
                    Cannot modify this user&apos;s primary role
                  </p>
                )}
              </div>
              <div className="space-y-2 pt-6">
                <div className="flex items-center gap-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="admin"
                      checked={formData.admin}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, admin: checked as boolean })
                      }
                      disabled={isSiteAdmin}
                    />
                    <Label htmlFor="admin" className={isSiteAdmin ? "text-muted-foreground" : ""}>
                      Admin
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="queryEdit"
                      checked={formData.queryEdit}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, queryEdit: checked as boolean })
                      }
                      disabled={isSiteAdmin}
                    />
                    <Label htmlFor="queryEdit" className={isSiteAdmin ? "text-muted-foreground" : ""}>
                      Query Edit
                    </Label>
                  </div>
                </div>
                {isSiteAdmin && (
                  <p className="text-xs text-muted-foreground">
                    Only district admins can modify these permissions
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Additional Roles</Label>
              <MultiDropdownSelector
                items={roleItems}
                values={formData.roles}
                onChange={(values) => setFormData({ ...formData, roles: values })}
                placeholder="Select roles..."
                width="w-full"
              />
            </div>

            <div className="space-y-2">
              <Label>School Access</Label>
              <MultiDropdownSelector
                items={schoolItems}
                values={formData.schools}
                onChange={(values) => setFormData({ ...formData, schools: values })}
                placeholder="Select schools..."
                width="w-full"
              />
              <p className="text-xs text-muted-foreground">
                The schools the person&apos;s Aeries account lists, refreshed each time they sign in. For someone with an
                Aeries account, a change made here lasts only until their next sign-in; use Extra schools for anything
                that should stay.
              </p>
            </div>

            {/* Extra schools: granted by hand, kept across sign-ins (super admins only) */}
            {!isSiteAdmin && (
              <div className="space-y-2">
                <Label>Extra schools</Label>
                <MultiDropdownSelector
                  items={extraSchoolItems}
                  values={extraSchoolValues}
                  onChange={(values) => setFormData({ ...formData, addedSchools: values.join(", ") })}
                  placeholder="None"
                  width="w-full"
                />
                <p className="text-xs text-muted-foreground">
                  Schools this person can open in addition to the list above. Use it for someone who needs a school
                  Aeries does not give them, or who has no Aeries account. Sign-in never changes it.
                </p>
              </div>
            )}

            {/* Caseload: extra students who count as this person's own (special ed case managers) */}
            {!isSiteAdmin && (
              <div className="space-y-2 border-t pt-4 mt-4">
                <Label htmlFor="caseloadStudents">Caseload</Label>
                <Textarea
                  id="caseloadStudents"
                  value={formData.caseloadStudents}
                  onChange={(e) => setFormData({ ...formData, caseloadStudents: e.target.value })}
                  placeholder="Student permanent IDs, separated by commas or new lines"
                  rows={3}
                  className="text-sm font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  {caseloadCount === 0 ? "No students." : `${caseloadCount} ${caseloadCount === 1 ? "student" : "students"}.`} For
                  a special ed case manager: these students count as theirs, on top of anyone rostered in their classes.
                  It only matters for people whose role is set to own students only.
                </p>
              </div>
            )}

            {/* Manual Overrides Section - Only for Super Admins */}
            {!isSiteAdmin && (
              <details
                className="border-t pt-4 mt-4"
                open={Boolean(formData.addedSchools || formData.blockedSchools || formData.addedRoles || formData.blockedRoles) || undefined}
              >
                <summary className="cursor-pointer text-sm font-semibold mb-3 text-orange-600 dark:text-orange-400">
                  Manual overrides
                </summary>
                <p className="text-xs text-muted-foreground mb-4">
                  These overrides take precedence over Aeries permissions. Use comma-separated values.
                </p>
                <div className="grid grid-cols-2 gap-4">
                  {/* added schools are picked above, under School Access */}
                  <div className="space-y-2">
                    <Label htmlFor="blockedSchools" className="text-destructive dark:text-red-400">
                      Block Schools (codes)
                    </Label>
                    <Input
                      id="blockedSchools"
                      value={formData.blockedSchools}
                      onChange={(e) => setFormData({ ...formData, blockedSchools: e.target.value })}
                      placeholder="e.g., 101, 102"
                      className="text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      Remove access even if granted by Aeries
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="addedRoles" className="ink-success dark:text-green-400">
                      Add Roles
                    </Label>
                    <Input
                      id="addedRoles"
                      value={formData.addedRoles}
                      onChange={(e) => setFormData({ ...formData, addedRoles: e.target.value })}
                      placeholder="e.g., TEACHER, GRADEDISTRIBUTION"
                      className="text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      Grant additional roles
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="blockedRoles" className="text-destructive dark:text-red-400">
                      Block Roles
                    </Label>
                    <Input
                      id="blockedRoles"
                      value={formData.blockedRoles}
                      onChange={(e) => setFormData({ ...formData, blockedRoles: e.target.value })}
                      placeholder="e.g., AIQUERY, ADMIN"
                      className="text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      Remove roles even if assigned
                    </p>
                  </div>
                </div>
              </details>
            )}
          </div>

          <SheetFooter className="mt-auto gap-2 border-t pt-4">
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)} disabled={isLoading}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={isLoading}>
              {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
