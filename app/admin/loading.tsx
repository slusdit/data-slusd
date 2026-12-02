import { TablePageSkeleton } from "@/app/components/PageSkeleton";

// Streams immediately while the admin dashboard's queries run (finding P9).
export default function Loading() {
  return <TablePageSkeleton label="Loading admin dashboard" controls={5} />;
}
