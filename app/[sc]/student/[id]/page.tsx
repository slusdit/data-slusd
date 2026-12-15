import BackButton from "@/app/components/BackButton";
import { auth, SessionUser } from "@/auth";
import { formatIsoDate, userCanViewStudentAt } from "@/lib/studentSummary";
import { studentScopeFor } from "@/lib/studentScope";
import { fetchStudentSummary } from "@/lib/studentSummaryQuery";
import { redirect } from "next/navigation";

export const metadata = { title: "Student" };

export default async function StudentDemoPage(
  props: {
      params: Promise<{ id: string; sc: string }>
    }
) {
  const params = await props.params;

  const {
    id,
    sc
  } = params;

  const session = await auth();
  const user = session?.user as SessionUser | undefined;
  if (!user) {
    redirect("/");
  }

  // Enforce that the viewer may access this student's school (same rule as the side panel).
  if (!userCanViewStudentAt(user, sc)) {
    return (
      <div className="container mx-auto p-6">
        <div className="bg-card rounded-xl border border-border/70 shadow-card p-6 text-center">
          <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
          <p className="text-muted-foreground mb-4">
            You do not have access to student records for this school.
          </p>
          <BackButton />
        </div>
      </div>
    );
  }

  // Named columns and bound parameters (lib/studentSummaryQuery); null when there is no such active student
  // A classroom-level user only finds their own students (rosters and caseload)
  const student = await fetchStudentSummary(sc, id, studentScopeFor(user));

  return (
    <div className="container mx-auto p-6">
      <div className="bg-card rounded-xl border border-border/70 shadow-card p-6">
          <BackButton />
          <h1 className="text-2xl font-bold mb-4 text-center">Student Details</h1>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-muted/10 p-4 rounded-md">
              <p className="text-sm text-muted-foreground">Student ID</p>
              <p className="text-lg font-semibold">{id}</p>
            </div>

            <div className="bg-muted/10 p-4 rounded-md">
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="text-lg font-semibold">{student ? `${student.lastName}, ${student.firstName}` : "Not found"}</p>
            </div>
            <div className="bg-muted/10 p-4 rounded-md">
              <p className="text-sm text-muted-foreground">Grade</p>
              <p className="text-lg font-semibold">{student?.grade}</p>
            </div>
            <div className="bg-muted/10 p-4 rounded-md">
              <p className="text-sm text-muted-foreground">Parent / Guardian</p>
              <p className="text-lg font-semibold">{student?.parent}</p>
            </div>
            <div className="bg-muted/10 p-4 rounded-md">
              <p className="text-sm text-muted-foreground">Birth Date</p>
              <p className="text-lg font-semibold">{student ? formatIsoDate(student.birthDate) : ""}</p>
            </div>
            <div className="bg-muted/10 p-4 rounded-md">
              <p className="text-sm text-muted-foreground">Phone</p>
              <p className="text-lg font-semibold">{student?.phone}</p>
            </div>
          </div>
        </div>
    </div>
  );
}