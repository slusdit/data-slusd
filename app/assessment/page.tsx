import { ClipboardList } from "lucide-react";
import PageHeader from "@/app/components/PageHeader";

export const metadata = { title: "Assessment" };

export default function AssessmentPage() {
  return (
    <div className="container mx-auto py-6">
      <PageHeader
        title="Assessment"
        badges={
          <span className="rounded-full border border-amber-400/60 bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            Preview
          </span>
        }
      />
      <div className="bg-card flex flex-col items-center justify-center rounded-xl border border-border/70 p-12 text-center shadow-card">
        <div className="bg-muted mb-4 flex h-14 w-14 items-center justify-center rounded-full">
          <ClipboardList className="text-muted-foreground h-7 w-7" />
        </div>
        <h2 className="mb-2 text-xl font-semibold">Coming soon</h2>
        <p className="text-muted-foreground max-w-md text-sm">
          The assessment dashboard is under development. It isn&apos;t connected to
          live data yet — check back later.
        </p>
      </div>
    </div>
  );
}
