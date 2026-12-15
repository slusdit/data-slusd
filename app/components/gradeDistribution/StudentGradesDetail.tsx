"use client";

// Master/detail panel for the grade distribution grid: expanding a teacher / course
// row lists that row's students and marks, under the same student filters as the page.
// Replaces the dialog that used to open from the teacher's name.
import "@/app/components/providers/agGridSetup";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import type { CellStyle, ColDef, ICellRendererParams } from "ag-grid-community";
import { Loader2 } from "lucide-react";
import { useTheme } from "next-themes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { dataGridTheme } from "@/lib/agGridTheme";
import type { GradeRow } from "@/lib/gradeDistribution";
import { getStudentGrades } from "@/lib/prismaActions";

/** Height of an expanded row; the student grid scrolls inside it. */
export const STUDENT_DETAIL_ROW_HEIGHT = 440;

/** The page's student filters, provided around the grid through StudentDetailFiltersContext. */
export type StudentDetailFilters = {
  gender?: string;
  ell?: string;
  specialEd?: string;
  ard?: string;
  periods?: string[];
};

const NO_FILTERS: StudentDetailFilters = {};
export const StudentDetailFiltersContext = createContext<StudentDetailFilters>(NO_FILTERS);

type StudentGrade = {
  studentId: string;
  studentNumber: string;
  grade: string | null;
  period: string | null;
  gender: string | null;
  courseNumber: string | null;
  courseTitle: string | null;
  section: string | null;
  term: string;
  mark: string;
  teacherName: string;
  specialEd: string | null;
  ell: string | null;
  ard: string | null;
  schoolYear: string;
};

const MARK_TINT: Record<string, string> = {
  A: "rgba(46, 134, 193, 0.2)",
  B: "rgba(93, 173, 226, 0.2)",
  C: "rgba(244, 208, 63, 0.2)",
  D: "rgba(230, 126, 34, 0.2)",
  F: "rgba(192, 57, 43, 0.2)",
};

/** "B+" -> "B"; anything that is not a letter grade -> null. */
export function markLetter(mark: string | null | undefined): keyof typeof MARK_TINT | null {
  const match = (mark ?? "").match(/^([ABCDF])[+-]?$/);
  return match ? match[1] : null;
}

export function summarizeMarks(students: { mark: string | null }[]) {
  const summary = { A: 0, B: 0, C: 0, D: 0, F: 0, Other: 0, Total: students.length };
  for (const student of students) {
    const letter = markLetter(student.mark);
    if (letter) summary[letter as "A" | "B" | "C" | "D" | "F"]++;
    else summary.Other++;
  }
  return summary;
}

const COLUMN_DEFS: ColDef<StudentGrade>[] = [
  { field: "studentId", headerName: "Student ID", minWidth: 125 },
  { field: "studentNumber", headerName: "Student #", minWidth: 120, hide: true },
  { field: "grade", headerName: "Gr", minWidth: 75 },
  { field: "gender", headerName: "Gender", minWidth: 85 },
  { field: "courseTitle", headerName: "Course Name", minWidth: 150 },
  { field: "courseNumber", headerName: "Course #", minWidth: 120, hide: true },
  { field: "section", headerName: "Section", minWidth: 90, hide: true },
  { field: "period", headerName: "Per.", minWidth: 90 },
  {
    field: "mark",
    headerName: "Grade",
    minWidth: 100,
    cellStyle: (params): CellStyle | null => {
      const letter = markLetter(params.value);
      return letter ? { backgroundColor: MARK_TINT[letter], fontWeight: "bold" } : null;
    },
  },
  { field: "ell", headerName: "ELL", minWidth: 80 },
  { field: "specialEd", headerName: "Special Ed", minWidth: 100 },
  { field: "ard", headerName: "Race/Ethnicity", minWidth: 130 },
  { field: "term", headerName: "Term", minWidth: 100, hide: true },
  { field: "schoolYear", headerName: "School Year", minWidth: 120, hide: true },
  { field: "teacherName", headerName: "Teacher", minWidth: 100, hide: true },
];

const DEFAULT_COL_DEF: ColDef = { sortable: true, resizable: true, filter: true, floatingFilter: true, flex: 1 };

export default function StudentGradesDetail({ data: row }: ICellRendererParams<GradeRow>) {
  const { resolvedTheme } = useTheme();
  const gridRef = useRef<AgGridReact<StudentGrade>>(null);
  const [state, setState] = useState<{ students: StudentGrade[]; error: string | null; loading: boolean }>({
    students: [],
    error: null,
    loading: true,
  });

  const { gender, ell, specialEd, ard, periods } = useContext(StudentDetailFiltersContext);
  const periodKey = (periods ?? []).join(",");
  const sc = row?.sc;
  const tn = row?.tn;
  const term = row?.term;
  const courseTitle = row?.courseTitle;
  const schoolYear = row?.schoolYear;

  useEffect(() => {
    if (sc === undefined || !tn) return;
    let cancelled = false;
    getStudentGrades(
      Number(sc),
      tn,
      term,
      // the summary shows "Unknown" for a missing course title; there is nothing to match on
      courseTitle && courseTitle !== "Unknown" ? courseTitle : undefined,
      gender,
      ell,
      specialEd,
      ard,
      periodKey ? periodKey.split(",") : undefined,
      schoolYear
    )
      .then((result) => {
        if (cancelled) return;
        setState({ students: Array.isArray(result) ? (result as StudentGrade[]) : [], error: null, loading: false });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Error fetching student grade data:", error);
        setState({ students: [], error: error instanceof Error ? error.message : "Failed to load data", loading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [sc, tn, term, courseTitle, schoolYear, gender, ell, specialEd, ard, periodKey]);

  const summary = useMemo(() => summarizeMarks(state.students), [state.students]);

  const exportToCsv = useCallback(() => {
    gridRef.current?.api.exportDataAsCsv({
      fileName: `${row?.teacherName ?? "Teacher"}_Student_Grades_${term || "All"}_${new Date().toISOString().split("T")[0]}.csv`,
      allColumns: true,
    });
  }, [row?.teacherName, term]);

  return (
    <div className="flex flex-col gap-2 p-3 bg-muted/40" style={{ height: STUDENT_DETAIL_ROW_HEIGHT }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">
          {row?.teacherName} - Student Grades
          {courseTitle ? ` - ${courseTitle}` : ""}
          {term ? ` (${term})` : ""}
        </span>
        {!state.loading && !state.error && (
          <span className="flex flex-wrap gap-2">
            <Badge className="bg-blue-600">A: {summary.A}</Badge>
            <Badge className="bg-[#5DADE2]">B: {summary.B}</Badge>
            <Badge className="bg-yellow-500">C: {summary.C}</Badge>
            <Badge className="bg-orange-500">D: {summary.D}</Badge>
            <Badge className="bg-red-600">F: {summary.F}</Badge>
            {summary.Other > 0 && <Badge className="bg-gray-600">Other: {summary.Other}</Badge>}
            <Badge variant="outline">Total: {summary.Total}</Badge>
          </span>
        )}
        <Button size="sm" className="ml-auto" onClick={exportToCsv} disabled={state.loading || state.students.length === 0}>
          Export to CSV
        </Button>
      </div>

      {state.loading ? (
        <div className="flex flex-1 flex-col items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary mb-2" />
          <p className="text-sm font-medium">Loading student data...</p>
        </div>
      ) : state.error ? (
        <div className="flex-1 p-8 text-center text-destructive">
          <p>Error: {state.error}</p>
          <p className="text-sm mt-2">Please try again or contact support if the issue persists.</p>
        </div>
      ) : state.students.length === 0 ? (
        <div className="flex-1 p-8 text-center text-muted-foreground">No student grades found for this row.</div>
      ) : (
        <div className="flex-1 min-h-0">
          <AgGridReact<StudentGrade>
            ref={gridRef}
            theme={dataGridTheme(resolvedTheme)}
            rowData={state.students}
            columnDefs={COLUMN_DEFS}
            defaultColDef={DEFAULT_COL_DEF}
          />
        </div>
      )}
    </div>
  );
}
