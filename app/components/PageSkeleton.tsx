// Placeholders shown by a route's loading.tsx while its server work runs. Each has the
// shape of the page that replaces it, so the layout does not jump when the data arrives.
// Screen readers get one "Loading ..." announcement, not a list of grey boxes.
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

function LoadingRegion({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={`container mx-auto px-4 py-6 ${className}`}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-4">
        {children}
      </div>
    </div>
  );
}

/** Breadcrumb, title and one line of description, as in PageHeader. */
function HeaderSkeleton() {
  return (
    <div className="mb-6 space-y-3">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-8 w-72 max-w-full" />
      <Skeleton className="h-4 w-96 max-w-full" />
    </div>
  );
}

/** A table: header row and a block of rows. */
function TableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-card">
      <Skeleton className="h-10 w-full rounded-none" />
      <div className="space-y-2 p-3">
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-6 w-full" />
        ))}
      </div>
    </div>
  );
}

/** A saved report: title row, chart, table. `note` says what is happening underneath. */
export function ReportPageSkeleton({ label = "Running report", note }: { label?: string; note?: string }) {
  return (
    <LoadingRegion label={label}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-80 max-w-full" />
          <Skeleton className="h-4 w-[28rem] max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-9" />
          <Skeleton className="h-9 w-9" />
          <Skeleton className="h-9 w-20" />
        </div>
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <Skeleton className="h-9 w-64" />
      <TableSkeleton rows={12} />
    </LoadingRegion>
  );
}

/** A page of cards, such as a report category. */
export function CardGridSkeleton({ label = "Loading", cards = 9 }: { label?: string; cards?: number }) {
  return (
    <LoadingRegion label={label}>
      <HeaderSkeleton />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, index) => (
          <div key={index} className="space-y-2 rounded-xl border border-border/70 bg-card p-6 shadow-card">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}

/** A page that is mostly one table, with optional tabs or filters above it. */
export function TablePageSkeleton({ label = "Loading", controls = 4 }: { label?: string; controls?: number }) {
  return (
    <LoadingRegion label={label}>
      <HeaderSkeleton />
      {controls > 0 && (
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: controls }).map((_, index) => (
            <Skeleton key={index} className="h-9 w-28" />
          ))}
        </div>
      )}
      <TableSkeleton rows={12} />
    </LoadingRegion>
  );
}
