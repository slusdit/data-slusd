"use client";

// The "Customize" panel on the home page: which sections and snapshot cards to show
// and in what order, how favourites look and are ordered, and the page to start on.
//
// The panel edits a draft that the home page behind it renders straight away, so each
// change can be seen before it is saved. Save stores it for this user on the server
// (lib/actions/preferences); Cancel puts the page back as it was.
import { ArrowDown, ArrowUp, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import {
  HOME_SECTIONS,
  SNAPSHOT_METRICS,
  moveItem,
  setVisible,
  type HomePrefs,
  type SnapshotMetricId,
  type Toggle,
} from "@/lib/homePrefs";
import type { NavPage } from "@/lib/navPages";

export type HomeDraft = {
  home: HomePrefs;
  /** favourite report ids, in order */
  favoriteOrder: string[];
  /** nav page key, "home", or "" to follow the role default */
  startPage: string;
};

type Props = {
  open: boolean;
  draft: HomeDraft;
  onChange: (draft: HomeDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  onReset: () => void;
  saving: boolean;
  /** snapshot cards this user's roles allow */
  allowedMetrics: SnapshotMetricId[];
  favorites: { id: string; name: string }[];
  pages: NavPage[];
  /** title of the role default start page, when the role has one */
  roleStartTitle: string | null;
  /** why saving is unavailable (emulation), if it is */
  readOnlyReason?: string | null;
};

/** One row: move up, move down, what it is, and (optionally) a switch. */
function Row({
  label,
  description,
  index,
  count,
  onMove,
  checked,
  onCheckedChange,
}: {
  label: string;
  description?: string;
  index: number;
  count: number;
  onMove: (direction: -1 | 1) => void;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <li className="flex items-center gap-2 rounded-md border bg-card px-2 py-2">
      <div className="flex shrink-0 flex-col">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={`Move ${label} up`}
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          aria-label={`Move ${label} down`}
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="min-w-0 flex-1">
        <div className={`truncate text-sm font-medium ${checked === false ? "text-muted-foreground" : ""}`}>{label}</div>
        {description && <div className="truncate text-xs text-muted-foreground">{description}</div>}
      </div>
      {onCheckedChange && (
        <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={`Show ${label}`} />
      )}
    </li>
  );
}

function ToggleList<T extends string>({
  items,
  info,
  onChange,
}: {
  items: Toggle<T>[];
  info: (id: T) => { label: string; description?: string };
  onChange: (items: Toggle<T>[]) => void;
}) {
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <Row
          key={item.id}
          label={info(item.id).label}
          description={info(item.id).description}
          index={index}
          count={items.length}
          onMove={(direction) => onChange(moveItem(items, item.id, direction))}
          checked={item.visible}
          onCheckedChange={(visible) => onChange(setVisible(items, item.id, visible))}
        />
      ))}
    </ul>
  );
}

const sectionInfo = (id: string) => HOME_SECTIONS.find((section) => section.id === id) ?? { label: id, description: "" };
const metricInfo = (id: string) => ({ label: SNAPSHOT_METRICS.find((metric) => metric.id === id)?.label ?? id });

export default function HomeCustomizer({
  open,
  draft,
  onChange,
  onSave,
  onCancel,
  onReset,
  saving,
  allowedMetrics,
  favorites,
  pages,
  roleStartTitle,
  readOnlyReason,
}: Props) {
  const setHome = (home: Partial<HomePrefs>) => onChange({ ...draft, home: { ...draft.home, ...home } });

  // Cards the user's roles do not allow stay in the saved list (in case the role comes
  // back) but are not offered here.
  const shownMetrics = draft.home.metrics.filter((metric) => allowedMetrics.includes(metric.id));
  const setShownMetrics = (next: Toggle<SnapshotMetricId>[]) =>
    setHome({ metrics: [...next, ...draft.home.metrics.filter((metric) => !allowedMetrics.includes(metric.id))] });

  const orderedFavorites = draft.favoriteOrder
    .map((id) => favorites.find((favorite) => favorite.id === id))
    .filter((favorite): favorite is { id: string; name: string } => Boolean(favorite));

  return (
    // Not modal: no overlay, so the page behind stays visible as the preview. Clicking the
    // page must not dismiss the panel (that would throw the draft away); Escape and the
    // close button cancel.
    <Sheet open={open} modal={false} onOpenChange={(next) => !next && onCancel()}>
      <SheetContent
        side="right"
        onInteractOutside={(event) => event.preventDefault()}
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b p-6 pb-4 text-left">
          <SheetTitle>Customize your home page</SheetTitle>
          <SheetDescription>
            Changes show on the page behind this panel as you make them. They are yours alone and are kept when you save.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-8 overflow-y-auto p-6">
          <section aria-labelledby="customize-sections" className="space-y-3">
            <h3 id="customize-sections" className="text-sm font-semibold">
              Sections
            </h3>
            <ToggleList items={draft.home.sections} info={sectionInfo} onChange={(sections) => setHome({ sections })} />
            <div className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2">
              <Label htmlFor="customize-greeting" className="text-sm font-medium">
                Greeting with school and year
              </Label>
              <Switch
                id="customize-greeting"
                checked={draft.home.greeting}
                onCheckedChange={(greeting) => setHome({ greeting })}
              />
            </div>
          </section>

          <section aria-labelledby="customize-metrics" className="space-y-3">
            <h3 id="customize-metrics" className="text-sm font-semibold">
              Snapshot cards
            </h3>
            {shownMetrics.length === 0 ? (
              <p className="text-sm text-muted-foreground">No snapshot cards are available for your roles.</p>
            ) : (
              <>
                <ToggleList items={shownMetrics} info={metricInfo} onChange={setShownMetrics} />
                <p className="text-xs text-muted-foreground">A card you turn on loads its number after you save.</p>
              </>
            )}
          </section>

          <section aria-labelledby="customize-favorites" className="space-y-3">
            <h3 id="customize-favorites" className="text-sm font-semibold">
              Favorites
            </h3>
            <div className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2">
              <Label htmlFor="customize-charts" className="text-sm font-medium">
                Draw charts for favorites that have one
              </Label>
              <Switch
                id="customize-charts"
                checked={draft.home.favoritesStyle === "charts"}
                onCheckedChange={(charts) => setHome({ favoritesStyle: charts ? "charts" : "list" })}
              />
            </div>
            {orderedFavorites.length > 1 && (
              <ul className="space-y-2" aria-label="Order of favorites">
                {orderedFavorites.map((favorite, index) => (
                  <Row
                    key={favorite.id}
                    label={favorite.name}
                    index={index}
                    count={orderedFavorites.length}
                    onMove={(direction) =>
                      onChange({ ...draft, favoriteOrder: moveItem(orderedFavorites, favorite.id, direction).map((f) => f.id) })
                    }
                  />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="customize-start" className="space-y-3">
            <h3 id="customize-start" className="text-sm font-semibold">
              Start page
            </h3>
            <Label htmlFor="customize-start-page" className="text-sm font-normal text-muted-foreground">
              The page that opens when you come to the site. The Home link always brings you back here.
            </Label>
            <Select value={draft.startPage || "default"} onValueChange={(value) => onChange({ ...draft, startPage: value === "default" ? "" : value })}>
              <SelectTrigger id="customize-start-page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">{roleStartTitle ? `Default for my role (${roleStartTitle})` : "Home (default)"}</SelectItem>
                {roleStartTitle && <SelectItem value="home">Home</SelectItem>}
                {pages
                  .filter((page) => page.key !== "home")
                  .map((page) => (
                    <SelectItem key={page.key} value={page.key}>
                      {page.title}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </section>
        </div>

        <SheetFooter className="flex-col gap-2 border-t p-4 sm:flex-col sm:space-x-0">
          {readOnlyReason && <p className="text-sm text-muted-foreground">{readOnlyReason}</p>}
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onReset} disabled={saving || Boolean(readOnlyReason)}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset to defaults
            </Button>
            <div className="flex-1" />
            <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" onClick={onSave} disabled={saving || Boolean(readOnlyReason)}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
