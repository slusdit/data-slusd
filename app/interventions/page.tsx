import { TriangleAlert } from "lucide-react";
import Interventions from "@/app/components/Interventions";
import PageHeader from "@/app/components/PageHeader";
import EmptyState from "@/app/components/EmptyState";
import { loadInterventions } from "@/lib/interventionsData";
import { MAX_ROWS_LABEL } from "@/lib/reportLimits";

const DESCRIPTION =
  "Students with an F, a referral, a suspension, an intervention record or a COST referral this school year, one row per term, for the school chosen in the header.";

// Per request, never prerendered: the rows depend on who is signed in.
export const dynamic = "force-dynamic";

// Live Aeries data for the signed-in user: the school picker limits it, and a
// classroom-level user sees only their own students (lib/interventionsData.ts).
export default async function InterventionsPage() {
  const result = await loadInterventions();

  return (
    <div className="w-full px-2 py-4">
      <PageHeader title="Student Interventions" crumbLabel="Interventions" description={DESCRIPTION} />
      {!result.ok ? (
        <EmptyState
          icon={<TriangleAlert />}
          title="The intervention data could not be loaded"
          description="Aeries did not answer. Try again in a minute."
        />
      ) : (
        <>
          {result.truncated && (
            <div
              role="status"
              className="mb-4 flex items-start gap-3 rounded-md border border-amber-400/60 bg-amber-50 p-4 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="text-sm">
                More than {MAX_ROWS_LABEL} records came back, so some students are missing. Choose a single school in the
                header.
              </p>
            </div>
          )}
          {result.rows.length === 0 ? (
            <EmptyState
              title="Nothing recorded for these students"
              description="No F grades, referrals, suspensions, intervention records or COST referrals this school year."
            />
          ) : (
            <Interventions data={result.rows} title={`Student Interventions (${result.students.toLocaleString("en-US")} students)`} />
          )}
          <details className="mt-4 text-sm text-muted-foreground">
            <summary className="cursor-pointer font-medium text-foreground">What the columns mean</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Progress F&apos;s and Final F&apos;s: F marks on the term&apos;s progress report and report card. Blank at schools without letter grades.</li>
              <li>STAR bands: the student&apos;s latest STAR level this year (1 lowest, 4 highest). ELA is reading, or early literacy for students who have not taken reading.</li>
              <li>Referrals: discipline incidents in the term. Days of suspension: days on suspension dispositions for those incidents.</li>
              <li>
                Levels of intervention: the highest tier on an Aeries intervention record in the term. 3 is Tier 3, 2 is Tier 2, 1 is
                a record with no tier, 0 is none. Academic covers ELA, math and ELD; behavioral covers behavior and social/emotional.
              </li>
              <li>COST referral: an intervention record or a discipline disposition coded as a COST referral in the term.</li>
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
