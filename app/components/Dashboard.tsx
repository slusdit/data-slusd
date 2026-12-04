"use client";

// The home page. It is a stack of sections (snapshot cards, recently viewed,
// favourites, categories, quick actions) that each user arranges for themselves: order
// and visibility come from their saved preferences (lib/homePrefs), edited in the
// Customize panel (home/HomeCustomizer). Everything listed here is already limited on
// the server to what this user may open.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  Download,
  ExternalLink,
  HeartHandshake,
  Languages,
  LayoutGrid,
  MoreVertical,
  PlusCircle,
  FileUp,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Table2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { SessionUser } from "@/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { runSavedQuery } from "@/lib/actions/runSavedQuery";
import { resetHomeSettings, saveHomeSettings } from "@/lib/actions/preferences";
import { buildChartOptions } from "@/lib/chartOptions";
import {
  DEFAULT_HOME_PREFS,
  SNAPSHOT_METRICS,
  orderFavorites,
  type HomePrefs,
  type HomeSectionId,
  type SnapshotMetricId,
} from "@/lib/homePrefs";
import type { NavPage } from "@/lib/navPages";
import { reportHref, type ReportCategory, type SearchableReport } from "@/lib/reportSearch";
import { DataChart } from "./DataChart";
import EmptyState from "./EmptyState";
import { HomeCategories, HomeRecent } from "./HomeFinder";
import HomeCustomizer, { type HomeDraft } from "./home/HomeCustomizer";

// A favourite as the session carries it (a Query row with its category)
type Favorite = {
  id: string;
  name: string;
  description?: string | null;
  chart?: boolean;
  chartXKey?: string | null;
  chartYKey?: string | null;
  chartTypeKey?: string | null;
  chartStackKey?: boolean;
  widgetLinkOverride?: string | null;
  category?: { label: string; value: string } | null;
};

interface FavoriteData {
  rows: Record<string, unknown>[];
  loading: boolean;
  error: string | null;
}

interface DashboardProps {
  user: SessionUser;
  activeSchool?: number;
  /** the user's role-filtered report catalogue, categories and pages */
  reports?: SearchableReport[];
  categories?: ReportCategory[];
  pages?: NavPage[];
  schoolName?: string | null;
  yearLabel?: string | null;
  /** saved preferences, normalized on the server */
  home?: HomePrefs;
  favoriteOrder?: string[];
  startPage?: string | null;
  roleStartTitle?: string | null;
  /** snapshot cards the user's roles allow, and the rendered ones (those turned on) */
  allowedMetrics?: SnapshotMetricId[];
  snapshotCards?: Partial<Record<SnapshotMetricId, ReactNode>>;
}

const ACTION_STYLE: Record<string, { icon: LucideIcon; tile: string; tint: string }> = {
  gradedistribution: { icon: BarChart3, tile: "bg-blue-100 dark:bg-blue-900", tint: "text-blue-600 dark:text-blue-400" },
  interventions: { icon: HeartHandshake, tile: "bg-rose-100 dark:bg-rose-900", tint: "text-rose-600 dark:text-rose-400" },
  assessment: { icon: ClipboardList, tile: "bg-amber-100 dark:bg-amber-900", tint: "text-amber-700 dark:text-amber-400" },
  "doc-upload": { icon: FileUp, tile: "bg-sky-100 dark:bg-sky-900", tint: "text-sky-600 dark:text-sky-400" },
  "iep-upload": { icon: PlusCircle, tile: "bg-green-100 dark:bg-green-900", tint: "text-green-600 dark:text-green-400" },
  "rfep-upload": { icon: Languages, tile: "bg-teal-100 dark:bg-teal-900", tint: "text-teal-600 dark:text-teal-400" },
  "ai-query": { icon: Sparkles, tile: "bg-purple-100 dark:bg-purple-900", tint: "text-purple-600 dark:text-purple-400" },
  admin: { icon: Settings, tile: "bg-orange-100 dark:bg-orange-900", tint: "text-orange-600 dark:text-orange-400" },
};
const DEFAULT_ACTION_STYLE = { icon: LayoutGrid, tile: "bg-muted", tint: "text-muted-foreground" };
/** Pages reached from the header already; not repeated as quick actions. */
const NOT_QUICK_ACTIONS = ["home", "profile"];
const NO_ORDER: string[] = [];
const NO_METRICS: SnapshotMetricId[] = [];
const NO_CARDS: Partial<Record<SnapshotMetricId, ReactNode>> = {};

function exportRowsToCsv(name: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const cell = (value: unknown) => {
    if (value === null || value === undefined) return "";
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [headers.join(","), ...rows.map((row) => headers.map((header) => cell(row[header])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[^a-z0-9]/gi, "_")}_${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const favoriteHref = (favorite: Favorite) => favorite.widgetLinkOverride || reportHref(favorite);

export default function Dashboard({
  user,
  activeSchool,
  reports = [],
  categories = [],
  pages = [],
  schoolName,
  yearLabel,
  home = DEFAULT_HOME_PREFS,
  favoriteOrder = NO_ORDER,
  startPage = null,
  roleStartTitle = null,
  allowedMetrics = NO_METRICS,
  snapshotCards = NO_CARDS,
}: DashboardProps) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();

  // ---- preferences: saved (from the server), applied (just saved here), draft (being edited)
  const sessionFavorites = user?.favorites as unknown as Favorite[] | undefined;
  const favoriteIds = (sessionFavorites ?? []).map((favorite) => favorite.id).join(",");
  // the session hands over a new array each render; keep one per set of ids
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const favorites = useMemo(() => sessionFavorites ?? [], [favoriteIds]);
  const saved: HomeDraft = useMemo(
    () => ({
      home,
      favoriteOrder: orderFavorites(favorites, favoriteOrder).map((favorite) => favorite.id),
      startPage: startPage ?? "",
    }),
    [home, favoriteOrder, startPage, favorites]
  );
  const [applied, setApplied] = useState<HomeDraft | null>(null);
  const [draft, setDraft] = useState<HomeDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const customizing = draft !== null;
  const current = draft ?? applied ?? saved;
  const prefs = current.home;

  const saveDraft = useCallback(async () => {
    if (!draft) return;
    setSaving(true);
    const result = await saveHomeSettings({
      home: draft.home,
      favoriteOrder: draft.favoriteOrder,
      startPage: draft.startPage || null,
    }).catch(() => ({ ok: false as const, error: "Your settings could not be saved. Try again." }));
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setApplied(draft);
    setDraft(null);
    toast.success("Home page saved");
    router.refresh(); // loads any snapshot card that was just turned on
  }, [draft, router]);

  const resetAll = useCallback(async () => {
    setSaving(true);
    const result = await resetHomeSettings().catch(() => ({
      ok: false as const,
      error: "Your settings could not be reset. Try again.",
    }));
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setApplied({ home: DEFAULT_HOME_PREFS, favoriteOrder: favorites.map((favorite) => favorite.id), startPage: "" });
    setDraft(null);
    toast.success("Home page reset to the defaults");
    router.refresh();
  }, [router, favorites]);

  // ---- favourites
  const orderedFavorites = useMemo(() => orderFavorites(favorites, current.favoriteOrder), [favorites, current.favoriteOrder]);
  const drawCharts = prefs.favoritesStyle === "charts";
  const favoritesVisible = prefs.sections.find((section) => section.id === "favorites")?.visible !== false;
  const chartFavorites = useMemo(
    () => (drawCharts && favoritesVisible ? orderedFavorites.filter((favorite) => favorite.chart) : []),
    [orderedFavorites, drawCharts, favoritesVisible]
  );
  const [favoritesData, setFavoritesData] = useState<Record<string, FavoriteData>>({});

  // Fetch favourite report rows once per set of favourites / school (finding P2). Keyed on
  // the sorted ids so reordering does not run the reports again; chart options are built
  // in a separate effect so a theme toggle never re-runs SQL against Aeries.
  const chartFavoriteKey = chartFavorites
    .map((favorite) => favorite.id)
    .sort()
    .join(",");
  useEffect(() => {
    if (!chartFavoriteKey) return;
    let cancelled = false;
    for (const id of chartFavoriteKey.split(",")) {
      runSavedQuery(id)
        .then(({ rows, error }): FavoriteData => {
          if (error) throw new Error(error);
          return { rows, loading: false, error: null };
        })
        .catch((): FavoriteData => ({ rows: [], loading: false, error: "Failed to load" }))
        .then((update) => {
          if (!cancelled) setFavoritesData((previous) => ({ ...previous, [id]: update }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [chartFavoriteKey, activeSchool]);

  // Chart options for the favourites whose rows have arrived, rebuilt when the theme changes
  const chartOptionsById = useMemo(() => {
    // AG Charts options; built by lib/chartOptions
    const options: Record<string, unknown> = {};
    for (const favorite of chartFavorites) {
      const data = favoritesData[favorite.id];
      if (!data || data.loading || data.error || data.rows.length === 0) continue;
      options[favorite.id] = buildChartOptions({
        rows: data.rows,
        title: favorite.name,
        xKey: favorite.chartXKey,
        yKey: favorite.chartYKey,
        type: favorite.chartTypeKey,
        stacked: favorite.chartStackKey,
        theme: resolvedTheme,
        height: 220,
      } as Parameters<typeof buildChartOptions>[0]);
    }
    return options;
  }, [favoritesData, chartFavorites, resolvedTheme]);

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  };

  // ---- sections
  const visibleMetrics = prefs.metrics.filter((metric) => metric.visible && allowedMetrics.includes(metric.id));
  const quickActions = pages.filter((page) => !NOT_QUICK_ACTIONS.includes(page.key));

  const sections: Record<HomeSectionId, () => ReactNode> = {
    // drawn in the top row, between the greeting and Customize, not in the stack
    snapshot: () => null,

    recent: () => (
      <HomeRecent reports={reports} emptyHint={customizing ? "Reports you open will be listed here." : undefined} />
    ),

    favorites: () => (
      <section aria-labelledby="home-favorites" className="space-y-4">
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 text-yellow-500" />
          <h2 id="home-favorites" className="text-lg font-semibold">
            Favorites
          </h2>
          <Badge variant="secondary">{orderedFavorites.length}</Badge>
        </div>

        {orderedFavorites.length === 0 ? (
          <EmptyState
            icon={<Star />}
            title="No favorites yet"
            description="Open a report and select the star beside its title. Your favorites show up here, charts included."
          />
        ) : drawCharts ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orderedFavorites.map((favorite) =>
              favorite.chart ? (
                <FavoriteChartCard
                  key={favorite.id}
                  favorite={favorite}
                  data={favoritesData[favorite.id]}
                  chartOptions={chartOptionsById[favorite.id]}
                  theme={resolvedTheme}
                />
              ) : (
                <Card key={favorite.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader className="pb-2">
                    <Badge variant="outline" className="mb-2 text-xs w-fit">
                      {favorite.category?.label || "Report"}
                    </Badge>
                    <CardTitle className="text-base line-clamp-1">{favorite.name}</CardTitle>
                    {favorite.description && <CardDescription className="line-clamp-2">{favorite.description}</CardDescription>}
                  </CardHeader>
                  <CardContent className="pt-0">
                    <Button asChild variant="ghost" className="w-full justify-between">
                      <Link href={favoriteHref(favorite)}>
                        View Report
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              )
            )}
          </div>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {orderedFavorites.map((favorite) => (
              <li key={favorite.id}>
                <Link
                  href={favoriteHref(favorite)}
                  className="group flex h-full items-center gap-3 rounded-lg border bg-card px-3 py-2 transition-colors hover:border-primary"
                >
                  {favorite.chart ? (
                    <BarChart3 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <Table2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium group-hover:text-primary">{favorite.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{favorite.category?.label || "Report"}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    ),

    categories: () => <HomeCategories reports={reports} categories={categories} />,

    quickActions: () =>
      quickActions.length === 0 ? null : (
        <section aria-labelledby="home-actions" className="space-y-3">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-muted-foreground" />
            <h2 id="home-actions" className="text-lg font-semibold">
              Quick actions
            </h2>
          </div>
          <ul className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {quickActions.map((page) => {
              const style = ACTION_STYLE[page.key] ?? DEFAULT_ACTION_STYLE;
              const Icon = style.icon;
              return (
                <li key={page.key}>
                  <Link
                    href={page.href}
                    className="flex h-full items-center gap-3 rounded-lg border bg-card p-4 transition-shadow hover:shadow-lg"
                  >
                    <div className={`p-2 ${style.tile} rounded-lg shrink-0`}>
                      <Icon className={`h-5 w-5 ${style.tint}`} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{page.title}</div>
                      <div className="text-xs text-muted-foreground">{page.description}</div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ),
  };

  const nothingShown = prefs.sections.every((section) => !section.visible);
  const snapshotShown =
    visibleMetrics.length > 0 && prefs.sections.find((section) => section.id === "snapshot")?.visible !== false;

  return (
    <div className="flex-1 space-y-6 p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {prefs.greeting ? (
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {greeting()}, {user?.name?.split(" ")[0] || "there"}!
            </h1>
            {(schoolName || yearLabel) && (
              <p className="text-muted-foreground">{[schoolName, yearLabel].filter(Boolean).join(" · ")}</p>
            )}
          </div>
        ) : (
          <h1 className="sr-only">Home</h1>
        )}
        {snapshotShown && (
          <section
            aria-labelledby="home-snapshot"
            title={[schoolName || "All your schools", yearLabel].filter(Boolean).join(" · ")}
            className="ml-auto flex flex-wrap items-center divide-x divide-border/70"
          >
            <h2 id="home-snapshot" className="sr-only">
              School snapshot
            </h2>
            {visibleMetrics.map((metric) => (
              <div key={metric.id} className="px-1.5 first:pl-0 last:pr-0">
                {snapshotCards[metric.id] ?? (
                  <div className="px-2 py-0.5">
                    <h3 className="whitespace-nowrap text-[11px] font-medium leading-tight text-muted-foreground">
                      {SNAPSHOT_METRICS.find((known) => known.id === metric.id)?.label}
                    </h3>
                    <p className="text-xs leading-tight text-muted-foreground" title="Loads when you save.">
                      after saving
                    </p>
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
        <Button
          variant="outline"
          size="sm"
          className={snapshotShown ? "" : "ml-auto"}
          onClick={() => setDraft(current)}
          disabled={customizing}
        >
          <SlidersHorizontal className="h-4 w-4 mr-2" />
          Customize
        </Button>
      </div>

      {prefs.sections.map((section) => {
        if (!section.visible) return null;
        const content = sections[section.id]();
        return content ? <div key={section.id}>{content}</div> : null;
      })}

      {nothingShown && (
        <EmptyState
          icon={<SlidersHorizontal />}
          title="Every section is turned off"
          description="Use Customize to choose what your home page shows."
        />
      )}

      {draft && (
        <HomeCustomizer
          open
          draft={draft}
          onChange={setDraft}
          onSave={saveDraft}
          onCancel={() => setDraft(null)}
          onReset={resetAll}
          saving={saving}
          allowedMetrics={allowedMetrics}
          favorites={favorites.map((favorite) => ({ id: favorite.id, name: favorite.name }))}
          pages={pages}
          roleStartTitle={roleStartTitle}
          readOnlyReason={
            user?.isEmulating ? "You are emulating this user, so their home page cannot be changed from here." : null
          }
        />
      )}
    </div>
  );
}

function FavoriteChartCard({
  favorite,
  data,
  chartOptions,
  theme,
}: {
  favorite: Favorite;
  data?: FavoriteData;
  chartOptions?: unknown;
  theme?: string;
}) {
  const href = favoriteHref(favorite);
  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <Badge variant="outline" className="mb-2 text-xs">
              {favorite.category?.label || "Report"}
            </Badge>
            <Link href={href} className="block group">
              <CardTitle className="text-base line-clamp-1 group-hover:text-primary group-hover:underline transition-colors">
                {favorite.name}
              </CardTitle>
            </Link>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                <MoreVertical className="h-4 w-4" />
                <span className="sr-only">Open menu for {favorite.name}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={href} className="flex items-center gap-2">
                  <ExternalLink className="h-4 w-4" />
                  View Full Report
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => exportRowsToCsv(favorite.name, data?.rows ?? [])}
                disabled={!data?.rows?.length}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Export to CSV
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <Link href={href} aria-label={`Open ${favorite.name}`}>
          {data?.error ? (
            <div className="h-[220px] flex items-center justify-center text-muted-foreground">{data.error}</div>
          ) : !data || data.loading ? (
            <Skeleton className="h-[220px] w-full rounded-md" />
          ) : !chartOptions ? (
            <div className="h-[220px] flex items-center justify-center text-muted-foreground">No rows right now</div>
          ) : (
            <DataChart chartOptions={chartOptions} theme={theme} height={220} />
          )}
        </Link>
      </CardContent>
    </Card>
  );
}
