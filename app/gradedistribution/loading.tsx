import { TablePageSkeleton } from "@/app/components/PageSkeleton";

// Streams immediately while grade summaries are aggregated (finding P9).
export default function Loading() {
  return <TablePageSkeleton label="Loading grade distribution" controls={6} />;
}
