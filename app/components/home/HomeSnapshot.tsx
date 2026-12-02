// The snapshot cards on the home page: one number each, for the school and year chosen
// in the header. Server components: each card loads its own number and streams in when
// ready, so a slow Aeries query delays one card, not the page.
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SessionUser } from "@/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { SNAPSHOT_METRICS, type SnapshotMetricId } from "@/lib/homePrefs";
import { loadSnapshotCard } from "@/lib/homeSnapshot";
import type { SnapshotCardData } from "@/lib/snapshotMetrics";

const metricInfo = (id: SnapshotMetricId) => SNAPSHOT_METRICS.find((metric) => metric.id === id)!;

function CardFrame({ id, children }: { id: SnapshotMetricId; children: React.ReactNode }) {
  const info = metricInfo(id);
  return (
    <section aria-label={info.label} className="flex h-full flex-col rounded-lg border bg-card p-4">
      <h3 className="text-sm font-medium text-muted-foreground">{info.label}</h3>
      <div className="mt-1 flex-1">{children}</div>
      <details className="mt-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none hover:text-foreground">How this is counted</summary>
        <p className="mt-1 leading-relaxed">{info.definition}</p>
      </details>
    </section>
  );
}

/** Small columns, one per label, sharing one scale. The numbers are in the list beside them for screen readers. */
function MiniBars({ bars }: { bars: { label: string; value: number }[] }) {
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  return (
    <div className="mt-3">
      <div className="flex h-14 items-end gap-[2px]" aria-hidden="true">
        {bars.map((bar) => (
          <div key={bar.label} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${bar.label}: ${bar.value.toLocaleString("en-US")}`}>
            <div className="w-full rounded-t-[3px] bg-primary/70" style={{ height: `${Math.max((bar.value / max) * 100, 3)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px]" aria-hidden="true">
        {bars.map((bar) => (
          <div key={bar.label} className="min-w-0 flex-1 truncate text-center text-[10px] leading-none text-muted-foreground">
            {bar.label}
          </div>
        ))}
      </div>
      <ul className="sr-only">
        {bars.map((bar) => (
          <li key={bar.label}>
            Grade {bar.label}: {bar.value.toLocaleString("en-US")}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SnapshotCardView({ data }: { data: SnapshotCardData }) {
  if (data.status === "error") {
    return (
      <CardFrame id={data.id}>
        <p className="text-2xl font-semibold text-muted-foreground">—</p>
        <p className="mt-1 text-sm text-muted-foreground">This number could not be loaded just now.</p>
      </CardFrame>
    );
  }
  if (data.status === "empty") {
    return (
      <CardFrame id={data.id}>
        <p className="text-2xl font-semibold text-muted-foreground">—</p>
        <p className="mt-1 text-sm text-muted-foreground">{data.detail}</p>
      </CardFrame>
    );
  }
  return (
    <CardFrame id={data.id}>
      <p className="text-3xl font-bold tracking-tight tabular-nums">{data.value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{data.detail}</p>
      {data.bars && data.bars.length > 1 && <MiniBars bars={data.bars} />}
      {data.href && (
        <Link href={data.href} className="mt-2 inline-flex items-center gap-1 text-sm text-primary hover:underline">
          See the breakdown
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </CardFrame>
  );
}

async function SnapshotCard({ user, id }: { user: SessionUser; id: SnapshotMetricId }) {
  return <SnapshotCardView data={await loadSnapshotCard(user, id)} />;
}

function CardSkeleton({ id }: { id: SnapshotMetricId }) {
  return (
    <div role="status" className="flex h-full flex-col rounded-lg border bg-card p-4">
      <span className="sr-only">Loading {metricInfo(id).label}</span>
      <h3 className="text-sm font-medium text-muted-foreground" aria-hidden="true">
        {metricInfo(id).label}
      </h3>
      <Skeleton className="mt-2 h-9 w-28" />
      <Skeleton className="mt-2 h-4 w-48 max-w-full" />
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
