// The snapshot numbers on the home page: one small figure each, for the school and year
// chosen in the header. Server components: each loads its own number and streams in
// when ready, so a slow Aeries query delays one figure, not the page.
//
// They sit in the page's top row, between the greeting and the Customize button, so
// each is only a label over a number. The detail line and how the number is counted
// are in the tooltip (hover or keyboard focus); a figure with a breakdown is a link.
import { Suspense } from "react";
import Link from "next/link";
import type { SessionUser } from "@/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SNAPSHOT_METRICS, type SnapshotMetricId } from "@/lib/homePrefs";
import { loadSnapshotCard } from "@/lib/homeSnapshot";
import type { SnapshotCardData } from "@/lib/snapshotMetrics";

const metricInfo = (id: SnapshotMetricId) => SNAPSHOT_METRICS.find((metric) => metric.id === id)!;

const STAT_CLASS =
  "block rounded-md px-2 py-0.5 text-left outline-hidden transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring";

/** A label over a value; what is under `value` when there is no number is a dash. */
export function SnapshotStat({
  id,
  value,
  detail,
  href,
  muted = false,
}: {
  id: SnapshotMetricId;
  value: string;
  detail: string;
  href?: string;
  muted?: boolean;
}) {
  const info = metricInfo(id);
  const body = (
    <>
      <h3 className="whitespace-nowrap text-[11px] font-medium leading-tight text-muted-foreground">{info.label}</h3>
      <p className={`text-base font-semibold leading-tight tabular-nums ${muted ? "text-muted-foreground" : ""}`}>{value}</p>
      <span className="sr-only">
        {detail} {info.definition}
      </span>
    </>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {href ? (
          <Link href={href} className={STAT_CLASS}>
            {body}
          </Link>
        ) : (
          <div tabIndex={0} className={STAT_CLASS}>
            {body}
          </div>
        )}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs space-y-1">
        <p className="font-medium">{detail}</p>
        <p className="text-xs opacity-80">{info.definition}</p>
        {href && <p className="text-xs opacity-80">Select to see the breakdown.</p>}
      </TooltipContent>
    </Tooltip>
  );
}

export function SnapshotCardView({ data }: { data: SnapshotCardData }) {
  if (data.status === "error") return <SnapshotStat id={data.id} value="—" detail="This number could not be loaded just now." muted />;
  if (data.status === "empty") return <SnapshotStat id={data.id} value="—" detail={data.detail} muted />;
  return <SnapshotStat id={data.id} value={data.value} detail={data.detail} href={data.href} />;
}

async function SnapshotCard({ user, id }: { user: SessionUser; id: SnapshotMetricId }) {
  return <SnapshotCardView data={await loadSnapshotCard(user, id)} />;
}

function StatSkeleton({ id }: { id: SnapshotMetricId }) {
  return (
    <div role="status" className="px-2 py-0.5">
      <span className="sr-only">Loading {metricInfo(id).label}</span>
      <h3 className="whitespace-nowrap text-[11px] font-medium leading-tight text-muted-foreground" aria-hidden="true">
        {metricInfo(id).label}
      </h3>
      <Skeleton className="mt-0.5 h-4 w-12" />
    </div>
  );
}

/**
 * One figure per metric id, already filtered by the caller to what the user turned on
 * and may see (loadSnapshotCard checks the second part again). Returned as a map so
 * the home page can lay them out in the user's order.
 */
export function snapshotCards(user: SessionUser, ids: readonly SnapshotMetricId[]): Partial<Record<SnapshotMetricId, React.ReactNode>> {
  const cards: Partial<Record<SnapshotMetricId, React.ReactNode>> = {};
  for (const id of ids) {
    cards[id] = (
      <Suspense key={id} fallback={<StatSkeleton id={id} />}>
        <SnapshotCard user={user} id={id} />
      </Suspense>
    );
  }
  return cards;
}
