"use client";

// Saved views of a report: the "Views" button in the report header.
//
// A view is the user's own named arrangement of the report (columns, sort, grouping,
// pivot, filters, tab and chart type). Picking one applies it; one can be the default
// the report opens in. Views are private to the user and stored on the server
// (lib/actions/reportViews), so they follow the user between computers.
import { useState } from "react";
import { toast } from "sonner";
import { Bookmark, Check, ChevronDown, Plus, RefreshCw, Settings2, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  deleteReportView,
  saveReportViewAs,
  setDefaultReportView,
  type ReportViewsResult,
} from "@/lib/actions/reportViews";
import { MAX_VIEW_NAME_LENGTH, cleanViewName, type ReportViewRow, type SavedViewState } from "@/lib/reportViews";

type Props = {
  queryId: string;
  views: ReportViewRow[];
  onViewsChange: (views: ReportViewRow[]) => void;
  activeViewId: string | null;
  onActiveViewChange: (viewId: string | null) => void;
  /** show a view in the grid */
  onApply: (view: ReportViewRow) => void;
  /** what the report shows now, or null when the grid is not on screen */
  getCurrentState: () => SavedViewState | null;
  /** why views cannot be saved right now (e.g. emulating), if they cannot */
  readOnlyReason?: string | null;
};

export default function ReportViewsMenu({
  queryId,
  views,
  onViewsChange,
  activeViewId,
  onActiveViewChange,
  onApply,
  getCurrentState,
  readOnlyReason,
}: Props) {
  const [saveOpen, setSaveOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [name, setName] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const active = views.find((view) => view.id === activeViewId) ?? null;
  const cleanedName = cleanViewName(name);
  const replaces = cleanedName ? views.find((view) => view.name.toLowerCase() === cleanedName.toLowerCase()) : undefined;

  /** Run an action; on success take its fresh list of views. */
  const run = async (action: () => Promise<ReportViewsResult>, done: string): Promise<ReportViewRow[] | null> => {
    setPending(true);
    try {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return null;
      }
      onViewsChange(result.views);
      toast.success(done);
      return result.views;
    } catch {
      toast.error("That did not work. Try again.");
      return null;
    } finally {
      setPending(false);
    }
  };

  const save = async (viewName: string, asDefault: boolean) => {
    const state = getCurrentState();
    if (!state) {
      toast.info("Switch to Table to save a view");
      return false;
    }
    const saved = await run(
      () => saveReportViewAs({ queryId, name: viewName, state, makeDefault: asDefault }),
      `View "${viewName}" saved`
    );
    if (!saved) return false;
    onActiveViewChange(saved.find((view) => view.name === viewName)?.id ?? null);
    return true;
  };

  const openSave = () => {
    setName("");
    setMakeDefault(false);
    setSaveOpen(true);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 max-w-[14rem] gap-1.5 px-2.5" aria-label={active ? `Views: ${active.name}` : "Views"}>
            <Bookmark className={`h-4 w-4 shrink-0 ${active ? "fill-current" : ""}`} aria-hidden="true" />
            <span className="truncate">{active ? active.name : "Views"}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Saved views</DropdownMenuLabel>
          {views.length === 0 ? (
            <p className="px-2 pb-2 text-sm text-muted-foreground">
              None yet. Arrange the table the way you want it, then save it as a view.
            </p>
          ) : (
            views.map((view) => (
              <DropdownMenuItem key={view.id} onClick={() => onApply(view)}>
                <Check className={`h-4 w-4 mr-2 shrink-0 ${view.id === activeViewId ? "" : "invisible"}`} />
                <span className="min-w-0 flex-1 truncate">{view.name}</span>
                {view.isDefault && (
                  <>
                    <Star className="ml-2 h-3.5 w-3.5 shrink-0 text-yellow-500" aria-hidden="true" />
                    <span className="sr-only">(default)</span>
                  </>
                )}
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          {active && (
            <DropdownMenuItem disabled={pending || Boolean(readOnlyReason)} onClick={() => save(active.name, false)}>
              <RefreshCw className="h-4 w-4 mr-2 shrink-0" />
              <span className="truncate">Update &ldquo;{active.name}&rdquo;</span>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={Boolean(readOnlyReason)} onClick={openSave}>
            <Plus className="h-4 w-4 mr-2" />
            Save current view as...
          </DropdownMenuItem>
          {views.length > 0 && (
            <DropdownMenuItem
              onClick={() => {
                setConfirmDelete(null);
                setManageOpen(true);
              }}
            >
              <Settings2 className="h-4 w-4 mr-2" />
              Manage views...
            </DropdownMenuItem>
          )}
          {readOnlyReason && <p className="px-2 py-1.5 text-xs text-muted-foreground">{readOnlyReason}</p>}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Save as */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (!cleanedName) return;
              if (await save(cleanedName, makeDefault)) setSaveOpen(false);
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>Save this view</DialogTitle>
              <DialogDescription>
                Keeps the columns, sorting, grouping, filters, tab and chart type as they are now. Only you see your views.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="view-name">Name</Label>
              <Input
                id="view-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={MAX_VIEW_NAME_LENGTH}
                placeholder="e.g. 9th grade, below 2.0"
                autoFocus
              />
              {replaces && (
                <p className="text-sm text-muted-foreground">
                  You already have a view called &ldquo;{replaces.name}&rdquo;. Saving replaces it.
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="view-default" className="font-normal">
                Open this report in this view
              </Label>
              <Switch id="view-default" checked={makeDefault} onCheckedChange={setMakeDefault} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSaveOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || !cleanedName}>
                {pending ? "Saving..." : replaces ? "Replace view" : "Save view"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Manage */}
      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Your views of this report</DialogTitle>
            <DialogDescription>The default view is applied each time you open the report.</DialogDescription>
          </DialogHeader>
          {views.length === 0 ? (
            <p className="text-sm text-muted-foreground">You have no saved views of this report.</p>
          ) : (
            <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
              {views.map((view) => (
                <li key={view.id} className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{view.name}</span>
                  {view.isDefault && <Badge variant="secondary">Default</Badge>}
                  {confirmDelete === view.id ? (
                    <>
                      <span className="text-sm text-muted-foreground">Delete this view?</span>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={pending}
                        onClick={async () => {
                          const left = await run(
                            () => deleteReportView({ queryId, viewId: view.id }),
                            `View "${view.name}" deleted`
                          );
                          if (left && view.id === activeViewId) onActiveViewChange(null);
                          setConfirmDelete(null);
                        }}
                      >
                        Delete
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setConfirmDelete(null)}>
                        Keep
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending || Boolean(readOnlyReason)}
                        onClick={() =>
                          run(
                            () => setDefaultReportView({ queryId, viewId: view.isDefault ? null : view.id }),
                            view.isDefault ? "This report has no default view now" : `"${view.name}" is now the default view`
                          )
                        }
                      >
                        {view.isDefault ? "Clear default" : "Make default"}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        disabled={pending || Boolean(readOnlyReason)}
                        onClick={() => setConfirmDelete(view.id)}
                        aria-label={`Delete the view ${view.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {readOnlyReason && <p className="text-sm text-muted-foreground">{readOnlyReason}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setManageOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
