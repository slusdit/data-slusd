"use client";
// Registers AG Grid Enterprise modules + licence for this grid
import "@/app/components/providers/agGridSetup";

import { useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { AgGridReact, type CustomCellRendererProps } from "ag-grid-react";
import type { ColDef, RowDragEndEvent } from "ag-grid-community";
import { ADMIN_GRID_HEIGHT, ADMIN_STATUS_BAR } from "@/app/components/adminGrid";
import FillHeight from "@/app/components/FillHeight";
import { adminGridTheme } from "@/lib/agGridTheme";
import GridSearchInput from "./GridSearchInput";
import {
  addQueryCategory,
  updateQueryCategory,
  deleteQueryCategory,
} from "@/lib/formActions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Pencil, Trash2, Plus, TriangleAlert, List, Grid3x3, ArrowUp, ArrowDown } from "lucide-react";
import MultiDropdownSelector from "./MultiDropdownSelector";
import { formatRole } from "@/lib/roles";
import { categoryValueFromLabel } from "@/lib/reportAccess";
import CategoryAccessMatrix from "./CategoryAccessMatrix";
import { reorderCategories } from "@/lib/actions/adminAccess";

type CategoryRole = {
  id: string;
  role: string;
  label?: string | null;
};

type Category = {
  id: string;
  label: string;
  value: string;
  sort: number;
  roles: CategoryRole[];
};

type CategoryAdminGridProps = {
  categories: Category[];
  roles: CategoryRole[];
  /** how many reports each category holds, by category id */
  reportCounts?: Record<string, number>;
};

const NO_COUNTS: Record<string, number> = {};

type FormData = {
  id: string;
  label: string;
  value: string;
  sort: number;
  roleIds: string[];
};

const emptyForm: FormData = {
  id: "",
  label: "",
  value: "",
  sort: 0,
  roleIds: [],
};

type CategoryGridContext = {
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
  reportCounts: Record<string, number>;
  /** move a category one place up (-1) or down (1) */
  onMove: (category: Category, direction: -1 | 1) => void;
  /** ids in the order shown, to know which rows are first and last */
  order: string[];
  reordering: boolean;
};

function CategoryRolesCell({ data }: CustomCellRendererProps<Category>) {
  if (!data) return null;
  return (
    <div className="flex h-full items-center gap-1 overflow-hidden">
      {data.roles.length > 0 ? (
        data.roles.map((role) => (
          <Badge key={role.id} variant="secondary" className="text-xs shrink-0">
            {role.role}
          </Badge>
        ))
      ) : (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="h-3 w-3" aria-hidden="true" />
          Everyone
        </span>
      )}
    </div>
  );
}

function CategoryActionsCell({ data, context }: CustomCellRendererProps<Category, unknown, CategoryGridContext>) {
  if (!data) return null;
  return (
    <div className="flex h-full items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-7 p-0"
        onClick={() => context.onMove(data, -1)}
        disabled={context.reordering || context.order[0] === data.id}
        aria-label={`Move ${data.label} up`}
        title="Move up"
      >
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-7 p-0"
        onClick={() => context.onMove(data, 1)}
        disabled={context.reordering || context.order[context.order.length - 1] === data.id}
        aria-label={`Move ${data.label} down`}
        title="Move down"
      >
        <ArrowDown className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => context.onEdit(data)} aria-label={`Edit ${data.label}`}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => context.onDelete(data)} aria-label={`Delete ${data.label}`}>
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
    </div>
  );
}

/** The roles as text, for search, filtering, sorting and the tooltip. */
const rolesText = (category: Category) =>
  category.roles.length > 0 ? category.roles.map((role) => role.role).join(", ") : "Everyone (no roles set)";

const COLUMN_DEFS: ColDef<Category>[] = [
  { headerName: "Label", field: "label", width: 280, filter: "agTextColumnFilter", floatingFilter: true, rowDrag: true },
  { headerName: "Value", field: "value", width: 240, filter: "agTextColumnFilter", floatingFilter: true },
  {
    headerName: "Reports",
    colId: "reports",
    width: 120,
    type: "numericColumn",
    valueGetter: (params) => (params.data ? (params.context as CategoryGridContext).reportCounts[params.data.id] ?? 0 : null),
    filter: "agNumberColumnFilter",
    floatingFilter: true,
  },
  { headerName: "Order", field: "sort", width: 110, filter: "agNumberColumnFilter", floatingFilter: true },
  {
    headerName: "Who can open it",
    colId: "roles",
    flex: 1,
    minWidth: 300,
    valueGetter: (params) => (params.data ? rolesText(params.data) : ""),
    tooltipValueGetter: (params) => (params.data ? rolesText(params.data) : ""),
    filter: "agTextColumnFilter",
    floatingFilter: true,
    cellRenderer: CategoryRolesCell,
  },
  { headerName: "Actions", colId: "actions", width: 170, pinned: "right", sortable: false, filter: false, resizable: false, cellRenderer: CategoryActionsCell },
];

const DEFAULT_COL_DEF: ColDef<Category> = { resizable: true, sortable: true };

const bySort = (list: Category[]) => [...list].sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label));

export default function CategoryAdminGrid({
  categories: initialCategories,
  roles,
  reportCounts = NO_COUNTS,
}: CategoryAdminGridProps) {
  const [categories, setCategories] = useState<Category[]>(() => bySort(initialCategories));
  const [reordering, setReordering] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [formData, setFormData] = useState<FormData>(emptyForm);
  const [isLoading, setIsLoading] = useState(false);
  const [quickFilter, setQuickFilter] = useState("");
  const { resolvedTheme } = useTheme();
  const router = useRouter();
  const [view, setView] = useState<"list" | "access">("list");

  // Other tabs change what this one shows (a report moved, a role renamed) and the page
  // re-fetches after every change here; adopt the fresh list when it arrives.
  const [seenCategories, setSeenCategories] = useState(initialCategories);
  if (seenCategories !== initialCategories) {
    setSeenCategories(initialCategories);
    setCategories(bySort(initialCategories));
  }

  const roleItems = useMemo(() => {
    const uniqueRoles = new Map<string, { id: string; label: string }>();
    roles.forEach((r) => {
      if (!uniqueRoles.has(r.role)) {
        uniqueRoles.set(r.role, { id: r.id, label: formatRole(r) });
      }
    });
    return Array.from(uniqueRoles.values()).sort((a, b) =>
      a.label.localeCompare(b.label)
    );
  }, [roles]);

  const handleEdit = (category: Category) => {
    setSelectedCategory(category);
    setFormData({
      id: category.id,
      label: category.label,
      value: category.value,
      sort: category.sort,
      roleIds: category.roles.map((r) => r.id),
    });
    setEditDialogOpen(true);
  };

  const handleAdd = () => {
    setFormData({ ...emptyForm, sort: categories.reduce((max, c) => Math.max(max, c.sort), 0) + 1 });
    setAddDialogOpen(true);
  };

  const handleDelete = (category: Category) => {
    setSelectedCategory(category);
    setDeleteDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    setIsLoading(true);
    try {
      const result = await updateQueryCategory({
        id: formData.id,
        label: formData.label,
        value: formData.value,
        sort: formData.sort,
        roleIds: formData.roleIds,
      });
      setCategories((prev) =>
        bySort(prev.map((c) => (c.id === result.id ? result : c)))
      );
      toast.success("Category updated successfully");
      setEditDialogOpen(false);
      router.refresh();
    } catch (error) {
      toast.error("Failed to update category");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveAdd = async () => {
    if (!formData.label || !formData.value) {
      toast.error("Label and value are required");
      return;
    }
    setIsLoading(true);
    try {
      const result = await addQueryCategory({
        label: formData.label,
        value: formData.value,
        sort: formData.sort,
        roleIds: formData.roleIds,
      });
      setCategories((prev) => [...prev, result].sort((a, b) => a.sort - b.sort));
      toast.success("Category created successfully");
      setAddDialogOpen(false);
      router.refresh();
    } catch (error) {
      toast.error("Failed to create category");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedCategory) return;
    setIsLoading(true);
    try {
      await deleteQueryCategory(selectedCategory.id);
      setCategories((prev) => prev.filter((c) => c.id !== selectedCategory.id));
      toast.success("Category deleted successfully");
      setDeleteDialogOpen(false);
      router.refresh();
    } catch (error) {
      toast.error("Failed to delete category. It may still have queries assigned.");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  // handlers for the grid's action buttons, passed through the grid context so the
  // column definitions can stay constant
  /** Save a new order (ids, first first): shown at once, put back if the server says no. */
  const saveOrder = useCallback(
    async (ids: string[]) => {
      const previous = categories;
      const byId = new Map(previous.map((category) => [category.id, category]));
      setCategories(ids.map((id, index) => ({ ...byId.get(id)!, sort: index + 1 })));
      setReordering(true);
      try {
        const result = await reorderCategories(ids);
        if (!result.ok) {
          toast.error(result.error);
          setCategories(previous);
          return;
        }
        toast.success("Category order saved");
        router.refresh();
      } catch {
        toast.error("The order could not be saved. Try again.");
        setCategories(previous);
      } finally {
        setReordering(false);
      }
    },
    [categories, router]
  );

  const moveCategory = (category: Category, direction: -1 | 1) => {
    const ids = categories.map((c) => c.id);
    const from = ids.indexOf(category.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    void saveOrder(ids);
  };

  // Dragging a row: the grid has already moved it, so read the new order off the grid.
  const onRowDragEnd = (event: RowDragEndEvent<Category>) => {
    const ids: string[] = [];
    event.api.forEachNode((node) => {
      if (node.data) ids.push(node.data.id);
    });
    if (ids.length !== categories.length || ids.every((id, index) => id === categories[index].id)) return;
    void saveOrder(ids);
  };

  const order = useMemo(() => categories.map((category) => category.id), [categories]);
  const gridContext: CategoryGridContext = {
    onEdit: handleEdit,
    onDelete: handleDelete,
    onMove: moveCategory,
    reportCounts,
    order,
    reordering,
  };

  const categoryFormFields = (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="label">Label</Label>
        <Input
          id="label"
          value={formData.label}
          onChange={(e) => {
            const label = e.target.value;
            // while adding, the value follows the label until it is edited by hand
            const follows = addDialogOpen && formData.value === categoryValueFromLabel(formData.label);
            setFormData({ ...formData, label, ...(follows ? { value: categoryValueFromLabel(label) } : {}) });
          }}
          placeholder="e.g. Attendance Reports"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="value">Value</Label>
        <Input
          id="value"
          value={formData.value}
          onChange={(e) => setFormData({ ...formData, value: e.target.value })}
          placeholder="e.g. attendance-reports"
        />
        <p className="text-xs text-muted-foreground">
          The short name in the category&apos;s web address (/query/{formData.value || "value"}). Changing it breaks saved links.
        </p>
      </div>
      {/* the order is set in the list, by dragging a row or with its arrows */}
      <div className="space-y-2">
        <Label>Roles (users with any of these roles can access this category)</Label>
        <MultiDropdownSelector
          items={roleItems}
          values={formData.roleIds}
          onChange={(values) => setFormData({ ...formData, roleIds: values })}
          placeholder="Select roles..."
          width="w-full"
          maxDisplayItems={5}
        />
        <p className="text-xs text-muted-foreground">
          Leave empty to make the category visible to all users.
        </p>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-4">
        <h2 className="text-xl font-semibold">Query Categories ({categories.length})</h2>
        <GridSearchInput
          value={quickFilter}
          onChange={setQuickFilter}
          placeholder={view === "list" ? "Search categories..." : "Search roles or categories..."}
        />
        <div role="group" aria-label="Show" className="inline-flex rounded-md border p-0.5">
          <Button
            variant={view === "list" ? "secondary" : "ghost"}
            size="sm"
            className="h-8 gap-1.5"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List className="h-4 w-4" />
            Categories
          </Button>
          <Button
            variant={view === "access" ? "secondary" : "ghost"}
            size="sm"
            className="h-8 gap-1.5"
            aria-pressed={view === "access"}
            onClick={() => setView("access")}
          >
            <Grid3x3 className="h-4 w-4" />
            Role access
          </Button>
        </div>
        <Button onClick={handleAdd}>
          <Plus className="h-4 w-4 mr-2" />
          Add Category
        </Button>
      </div>

      {view === "access" ? (
        <CategoryAccessMatrix
          categories={categories}
          roles={roles}
          reportCounts={reportCounts}
          filter={quickFilter}
          onCategoryRolesChange={(categoryId, nextRoles) => {
            setCategories((prev) => prev.map((c) => (c.id === categoryId ? { ...c, roles: nextRoles } : c)));
            router.refresh();
          }}
        />
      ) : (
      <FillHeight fallback={ADMIN_GRID_HEIGHT} gap={28} className="w-full">
        <AgGridReact<Category>
          rowData={categories}
          columnDefs={COLUMN_DEFS}
          defaultColDef={DEFAULT_COL_DEF}
          context={gridContext}
          theme={adminGridTheme(resolvedTheme)}
          quickFilterText={quickFilter}
          animateRows={true}
          getRowId={(params) => params.data.id}
          statusBar={ADMIN_STATUS_BAR}
          rowDragManaged={true}
          onRowDragEnd={onRowDragEnd}
          overlayNoRowsTemplate='No categories yet. Click "Add Category" to create one.'
        />
      </FillHeight>
      )}

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Category</DialogTitle>
            <DialogDescription>
              Update category details and role assignments.
            </DialogDescription>
          </DialogHeader>
          {categoryFormFields}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={isLoading}>
              {isLoading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Category</DialogTitle>
            <DialogDescription>
              Create a new query category with role assignments.
            </DialogDescription>
          </DialogHeader>
          {categoryFormFields}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveAdd} disabled={isLoading}>
              {isLoading ? "Creating..." : "Create Category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Category</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{selectedCategory?.label}&quot;? This
              action cannot be undone. Queries in this category will become
              uncategorized.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} disabled={isLoading}>
              {isLoading ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
