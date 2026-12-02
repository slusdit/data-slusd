"use client";
// Registers AG Grid Enterprise modules + licence for this grid
import "@/app/components/providers/agGridSetup";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { AgGridReact, type CustomCellRendererProps } from "ag-grid-react";
import type { ColDef } from "ag-grid-community";
import { ADMIN_GRID_HEIGHT, ADMIN_STATUS_BAR } from "@/app/components/adminGrid";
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
import { Pencil, Trash2, Plus } from "lucide-react";
import MultiDropdownSelector from "./MultiDropdownSelector";
import { formatRole } from "@/lib/roles";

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
};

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

type CategoryGridContext = { onEdit: (category: Category) => void; onDelete: (category: Category) => void };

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
        <span className="text-xs text-muted-foreground">All users</span>
      )}
    </div>
  );
}

function CategoryActionsCell({ data, context }: CustomCellRendererProps<Category, unknown, CategoryGridContext>) {
  if (!data) return null;
  return (
    <div className="flex h-full items-center gap-1">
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
const rolesText = (category: Category) => (category.roles.length > 0 ? category.roles.map((role) => role.role).join(", ") : "All users");

const COLUMN_DEFS: ColDef<Category>[] = [
  { headerName: "Label", field: "label", width: 260, filter: "agTextColumnFilter", floatingFilter: true },
  { headerName: "Value", field: "value", width: 240, filter: "agTextColumnFilter", floatingFilter: true },
  { headerName: "Sort", field: "sort", width: 110, filter: "agNumberColumnFilter", floatingFilter: true, sort: "asc" },
  {
    headerName: "Roles",
    colId: "roles",
    flex: 1,
    minWidth: 300,
    valueGetter: (params) => (params.data ? rolesText(params.data) : ""),
    tooltipValueGetter: (params) => (params.data ? rolesText(params.data) : ""),
    filter: "agTextColumnFilter",
    floatingFilter: true,
    cellRenderer: CategoryRolesCell,
  },
  { headerName: "Actions", colId: "actions", width: 110, sortable: false, filter: false, cellRenderer: CategoryActionsCell },
];

const DEFAULT_COL_DEF: ColDef<Category> = { resizable: true, sortable: true };

export default function CategoryAdminGrid({
  categories: initialCategories,
  roles,
}: CategoryAdminGridProps) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [formData, setFormData] = useState<FormData>(emptyForm);
  const [isLoading, setIsLoading] = useState(false);
  const [quickFilter, setQuickFilter] = useState("");
  const { resolvedTheme } = useTheme();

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
    setFormData(emptyForm);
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
        prev.map((c) => (c.id === result.id ? result : c))
      );
      toast.success("Category updated successfully");
      setEditDialogOpen(false);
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
    } catch (error) {
      toast.error("Failed to delete category. It may still have queries assigned.");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  // handlers for the grid's action buttons, passed through the grid context so the
  // column definitions can stay constant
  const gridContext: CategoryGridContext = { onEdit: handleEdit, onDelete: handleDelete };

  const categoryFormFields = (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="label">Label</Label>
        <Input
          id="label"
          value={formData.label}
          onChange={(e) => setFormData({ ...formData, label: e.target.value })}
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
      </div>
      <div className="space-y-2">
        <Label htmlFor="sort">Sort Order</Label>
        <Input
          id="sort"
          type="number"
          value={formData.sort}
          onChange={(e) =>
            setFormData({ ...formData, sort: parseInt(e.target.value) || 0 })
          }
        />
      </div>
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
        <GridSearchInput value={quickFilter} onChange={setQuickFilter} placeholder="Search categories..." />
        <Button onClick={handleAdd}>
          <Plus className="h-4 w-4 mr-2" />
          Add Category
        </Button>
      </div>

      <div className={`${ADMIN_GRID_HEIGHT} w-full`}>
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
          overlayNoRowsTemplate='No categories yet. Click "Add Category" to create one.'
        />
      </div>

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
