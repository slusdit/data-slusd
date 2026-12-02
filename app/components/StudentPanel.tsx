"use client";

// A student's short record in a panel at the side of the page, so looking someone up
// from a report does not lose the report (its filters, sort and scroll position).
//
// StudentLink is an ordinary link to the student page. A plain click opens the panel
// instead; Ctrl/Cmd/middle click, "open in new tab" and a page without the panel all
// still go to the page. The panel's data comes from the getStudentSummary server
// action, which applies the same school check as the student page.
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { getStudentSummary } from "@/lib/actions/studentSummary";
import { formatIsoDate, studentHref, type StudentSummaryResult } from "@/lib/studentSummary";

type Target = { sc: string; id: string };

// The panel is mounted once (root layout); links anywhere on the page reach it through here.
const listeners = new Set<(target: Target) => void>();

/** Ask the panel to show a student. False when no panel is mounted, so the caller can navigate instead. */
export function openStudentPanel(target: Target): boolean {
  if (listeners.size === 0) return false;
  listeners.forEach((listener) => listener(target));
  return true;
}

export function StudentLink({
  sc,
  id,
  children,
  className = "text-blue-600 hover:underline dark:text-blue-400",
}: {
  sc: string | number;
  id: string | number;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={studentHref(sc, id)}
      className={className}
      onClick={(event) => {
        // let the browser handle new-tab and new-window clicks
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (openStudentPanel({ sc: String(sc), id: String(id) })) event.preventDefault();
      }}
    >
      {children ?? id}
    </Link>
  );
}

const PROBLEMS: Record<Exclude<StudentSummaryResult, { ok: true }>["reason"], { title: string; text: string }> = {
  denied: { title: "No access", text: "You do not have access to student records for this school." },
  notfound: {
    title: "Student not found",
    text: "No active student with this ID at this school in the selected school year.",
  },
  invalid: { title: "Student not found", text: "This row does not have a usable student ID and school code." },
  error: { title: "Could not load", text: "The student record could not be loaded. Close this panel and try again." },
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/40 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value || "—"}</dd>
    </div>
  );
}

export default function StudentPanelHost() {
  const [target, setTarget] = useState<Target | null>(null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<{ key: string; result: StudentSummaryResult } | null>(null);

  useEffect(() => {
    const show = (next: Target) => {
      setTarget(next);
      setOpen(true);
    };
    listeners.add(show);
    return () => {
      listeners.delete(show);
    };
  }, []);

  const key = target ? `${target.sc}/${target.id}` : "";
  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    const requestKey = `${target.sc}/${target.id}`;
    getStudentSummary(target.sc, target.id)
      .catch((): StudentSummaryResult => ({ ok: false, reason: "error" }))
      .then((result) => {
        if (!cancelled) setLoaded({ key: requestKey, result });
      });
    return () => {
      cancelled = true;
    };
  }, [target]);

  const result = loaded && loaded.key === key ? loaded.result : null;
  const student = result?.ok ? result.student : null;
  const problem = result && !result.ok ? PROBLEMS[result.reason] : null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="text-left">
          <SheetTitle className="flex items-center gap-2 pr-6">
            <UserRound className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {student ? (
              <span>
                {student.lastName}, {student.firstName}
              </span>
            ) : problem ? (
              problem.title
            ) : (
              <Skeleton className="h-6 w-48" />
            )}
          </SheetTitle>
          <SheetDescription>
            {target ? `Student ID ${target.id} · School ${target.sc}` : "Student record"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6" aria-live="polite" aria-busy={!result}>
          {!result && (
            <div role="status" className="grid grid-cols-2 gap-3">
              <span className="sr-only">Loading student record</span>
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          )}

          {problem && <p className="text-sm text-muted-foreground">{problem.text}</p>}

          {student && (
            <>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Field label="Grade" value={student.grade} />
                <Field label="Birth date" value={formatIsoDate(student.birthDate)} />
                <div className="col-span-2">
                  <Field label="Parent / guardian" value={student.parent} />
                </div>
                <div className="col-span-2">
                  <Field label="Phone" value={student.phone} />
                </div>
              </dl>
              <Button asChild variant="outline" className="w-full justify-between">
                <Link href={studentHref(student.sc, student.id)} onClick={() => setOpen(false)}>
                  Open the full student page
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
