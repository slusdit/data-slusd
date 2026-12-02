import { ReportPageSkeleton } from "@/app/components/PageSkeleton";

// Streams immediately while the report SQL runs against Aeries (finding P9).
export default function Loading() {
  return <ReportPageSkeleton label="Running report" note="Running report…" />;
}
