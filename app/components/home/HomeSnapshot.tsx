// The snapshot cards on the home page: one number each, for the school and year chosen
// in the header. Server components: each card loads its own number and streams in when
// ready, so a slow Aeries query delays one card, not the page.
//
// The cards are deliberately small (a label, the number and one line of detail) so the
// row stays a strip at the top of the page; the definition opens from the info icon and
// the breakdown from the arrow.
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import type { SessionUser } from "@/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { SNAPSHOT_METRICS, type SnapshotMetricId } from "@/lib/homePrefs";
import { loadSnapshotCard } from "@/lib/homeSnapshot";
import type { SnapshotCardData } from "@/lib/snapshotMetrics";

const metricInfo = (id: SnapshotMetricId) => SNAPSHOT_METRICS.find((metric) => metric.id === id)!;

function CardFrame({ id, href, children }: { id: SnapshotMetricId; href?: string; children: React.ReactNode }) {
  const info = metricInfo(id);
  return (
    <section aria-label={info.label} className="h-full rounded-lg border bg-card px-3 py-2">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
          <h3 className="min-w-0 flex-1 truncate">{info.label}</h3>
          <Info className="h-3.5 w-3.5 shrink-0 opacity-60 group-open:opacity-100 group-hover:opacity-100" aria-hidden="true" />
          <span className="sr-only">How this is counted</span>
        </summary>
        <p className="mb-1 mt-1 text-xs leading-relaxed text-muted-foreground">{info.definition}</p>
      </details>
      <div className="flex items-baseline gap-2">
        {children}
        {href && (
          <Link
            href={href}
            aria-label={`${info.label}: see the breakdown`}
            title="See the breakdown"
            className="ml-auto shrink-0 self-center rounded p-1 text-primary hover:bg-accent"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </section>
  );
}

export function SnapshotCardView({ data }: { data: SnapshotCardData }) {
  if (data.status !== "ok") {
    const detail = data.status === "error" ? "Could not be loaded just now." : data.detail;
    return (
      <CardFrame id={data.id}>
        <p className="text-xl font-semibold text-muted-foreground">—</p>
        <p className="min-w-0 truncate text-xs text-muted-foreground" title={detail}>
          {detail}
        </p>
      </CardFrame>
    );
  }
  return (
    <CardFrame id={data.id} href={data.href}>
      <p className="text-xl font-bold tracking-tight tabular-nums">{data.value}</p>
      <p className="min-w-0 truncate text-xs text-muted-foreground" title={data.detail}>
        {data.detail}
      </p>
    </CardFrame>
  );
}

async function SnapshotCard({ user, id }: { user: SessionUser; id: SnapshotMetricId }) {
  return <SnapshotCardView data={await loadSnapshotCard(user, id)} />;
}

function CardSkeleton({ id }: { id: SnapshotMetricId }) {
  return (
    <div role="status" className="h-full rounded-lg border bg-card px-3 py-2">
      <span className="sr-only">Loading {metricInfo(id).label}</span>
      <h3 className="text-xs font-medium text-muted-foreground" aria-hidden="true">
        {metricInfo(id).label}
      </h3>
      <Skeleton className="mt-1 h-6 w-24" />
    </div>
  );
}

/**
 * One card per metric id, already filtered by the caller to what the user turned on
 * and may see (loadSnapshotCard checks the second part again). Returned as a map so
 * the home page can lay them out in the user's order.
 */
export function snapshotCards(user: SessionUser, ids: readonly SnapshotMetricId[]): Partial<Record<SnapshotMetricId, React.ReactNode>> {
  const cards: Partial<Record<SnapshotMetricId, React.ReactNode>> = {};
  for (const id of ids) {
    cards[id] = (
      <Suspense key={id} fallback={<CardSkeleton id={id} />}>
        <SnapshotCard user={user} id={id} />
      </Suspense>
    );
  }
  return cards;
}
