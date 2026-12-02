import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyClientFilters,
  canQuery,
  emptyFilters,
  facetOptions,
  gradeChartTitle,
  gradeHeatmapCells,
  gradeRowId,
  gradeRowLabels,
  hasRequiredSelection,
  latestTerm,
  pruneClientSelections,
  scopeKey,
  sortTerms,
  toQueryParams,
  type GradeRow,
} from "./gradeDistribution";
import {
  buildGradeBarOptions,
  buildGradeHeatmapOptions,
  gradeChartHeight,
  heatmapScaleMax,
} from "./gradeDistributionChart";

function row(overrides: Partial<GradeRow>): GradeRow {
  return {
    sc: 16,
    tn: "101",
    teacherName: "Alvarez",
    department: "MATH",
    courseTitle: "Algebra 1",
    term: "SEM1",
    schoolYear: "2026-2027",
    aCount: 5,
    bCount: 3,
    cCount: 1,
    dCount: 1,
    fCount: 0,
    otherCount: 0,
    totalGrades: 10,
    aPercent: 50,
    bPercent: 30,
    cPercent: 10,
    dPercent: 10,
    fPercent: 0,
    otherPercent: 0,
    ...overrides,
  };
}

const ROWS = [
  row({}),
  row({ tn: "102", teacherName: "Brooks", courseTitle: "Algebra 1" }),
  row({ tn: "102", teacherName: "Brooks", courseTitle: "Geometry" }),
  row({ tn: "201", teacherName: "Chen", department: "ENG", courseTitle: "English 9" }),
  row({ sc: 2, tn: "301", teacherName: "Diaz", department: "MATH", courseTitle: "Algebra 1" }),
];

describe("scope and query", () => {
  it("needs a term and a school before querying", () => {
    assert.equal(canQuery(emptyFilters()), false);
    assert.equal(canQuery(emptyFilters({ terms: ["SEM1"] })), false);
    assert.equal(canQuery(emptyFilters({ terms: ["SEM1"], schools: ["16"] })), true);
  });

  it("needs a course or a teacher as well before showing data", () => {
    const scope = { terms: ["SEM1"], schools: ["16"] };
    assert.equal(hasRequiredSelection(emptyFilters(scope)), false);
    assert.equal(hasRequiredSelection(emptyFilters({ ...scope, courses: ["Algebra 1"] })), true);
    assert.equal(hasRequiredSelection(emptyFilters({ ...scope, teachers: ["Brooks"] })), true);
    assert.equal(hasRequiredSelection(emptyFilters({ courses: ["Algebra 1"] })), false);
  });

  it("keeps the same scope key when only client filters change", () => {
    const base = emptyFilters({ terms: ["SEM1"], schools: ["16", "2"] });
    assert.equal(scopeKey(base), scopeKey({ ...base, courses: ["Algebra 1"], teachers: ["Chen"], departments: ["ENG"] }));
  });

  it("changes the scope key for every server filter, ignoring selection order", () => {
    const base = emptyFilters({ terms: ["SEM1"], schools: ["16", "2"] });
    assert.equal(scopeKey(base), scopeKey({ ...base, schools: ["2", "16"] }));
    for (const change of [
      { schoolYear: ["2025-2026"] },
      { terms: ["SEM2"] },
      { schools: ["16"] },
      { periods: ["1"] },
      { gender: ["F"] },
      { ell: ["Y"] },
      { specialEd: ["Y"] },
      { ard: ["H"] },
    ]) {
      assert.notEqual(scopeKey(base), scopeKey({ ...base, ...change }), JSON.stringify(change));
    }
  });

  it("builds the server arguments, leaving out the client filters", () => {
    const params = toQueryParams(
      emptyFilters({
        schoolYear: ["2026-2027"],
        terms: ["SEM1"],
        schools: ["16", "2"],
        periods: ["1", "2"],
        gender: ["F"],
        ell: ["Y"],
        courses: ["Algebra 1"],
        teachers: ["Brooks"],
        departments: ["MATH"],
      })
    );
    assert.deepEqual(params, {
      schoolYear: "2026-2027",
      terms: ["SEM1"],
      scs: [16, 2],
      periods: ["1", "2"],
      genderStatus: "F",
      ellStatus: "Y",
      specialEdStatus: undefined,
      ardStatus: undefined,
    });
  });

  it("sends undefined rather than empty lists", () => {
    const params = toQueryParams(emptyFilters());
    assert.equal(params.terms, undefined);
    assert.equal(params.scs, undefined);
    assert.equal(params.periods, undefined);
    assert.equal(params.schoolYear, undefined);
  });
});

describe("applyClientFilters", () => {
  it("returns the same rows when nothing is selected", () => {
    assert.equal(applyClientFilters(ROWS, emptyFilters()), ROWS);
  });

  it("filters by school, department, course and teacher together", () => {
    const names = (filters: Parameters<typeof emptyFilters>[0]) =>
      applyClientFilters(ROWS, emptyFilters(filters)).map((r) => `${r.teacherName}/${r.courseTitle}`);
    assert.deepEqual(names({ schools: ["16"] }), ["Alvarez/Algebra 1", "Brooks/Algebra 1", "Brooks/Geometry", "Chen/English 9"]);
    assert.deepEqual(names({ courses: ["Algebra 1"] }), ["Alvarez/Algebra 1", "Brooks/Algebra 1", "Diaz/Algebra 1"]);
    assert.deepEqual(names({ schools: ["16"], courses: ["Algebra 1"], teachers: ["Brooks"] }), ["Brooks/Algebra 1"]);
    assert.deepEqual(names({ departments: ["ENG"], courses: ["Algebra 1"] }), []);
  });

  it("can leave one filter out", () => {
    const filters = emptyFilters({ courses: ["Geometry"], teachers: ["Alvarez"] });
    assert.equal(applyClientFilters(ROWS, filters).length, 0);
    assert.deepEqual(
      applyClientFilters(ROWS, filters, "teachers").map((r) => r.teacherName),
      ["Brooks"]
    );
  });
});

describe("facetOptions", () => {
  it("offers every teacher the other filters allow, so more than one can be picked", () => {
    const filters = emptyFilters({ schools: ["16"], courses: ["Algebra 1"], teachers: ["Alvarez"] });
    assert.deepEqual(facetOptions(ROWS, filters, "teachers"), ["Alvarez", "Brooks"]);
  });

  it("narrows courses to the selected teachers and schools", () => {
    assert.deepEqual(facetOptions(ROWS, emptyFilters({ schools: ["16"], teachers: ["Brooks"] }), "courses"), [
      "Algebra 1",
      "Geometry",
    ]);
    assert.deepEqual(facetOptions(ROWS, emptyFilters({ schools: ["2"] }), "courses"), ["Algebra 1"]);
  });

  it("keeps a selected value listed even when no row has it", () => {
    assert.deepEqual(facetOptions(ROWS, emptyFilters({ schools: ["2"], departments: ["ENG"] }), "departments"), ["ENG", "MATH"]);
  });
});

describe("pruneClientSelections", () => {
  it("drops selections that are not in the new rows", () => {
    const filters = emptyFilters({ courses: ["Algebra 1", "Physics"], teachers: ["Zed"], departments: ["MATH"] });
    const pruned = pruneClientSelections(filters, ROWS);
    assert.deepEqual(pruned.courses, ["Algebra 1"]);
    assert.deepEqual(pruned.teachers, []);
    assert.deepEqual(pruned.departments, ["MATH"]);
  });

  it("returns the same object when nothing was dropped", () => {
    const filters = emptyFilters({ courses: ["Algebra 1"], schools: ["16"] });
    assert.equal(pruneClientSelections(filters, ROWS), filters);
  });
});

describe("terms", () => {
  it("sorts in calendar order with unknown terms last", () => {
    assert.deepEqual(sortTerms(["SEM2", "XTRA", "PRG1", "SEM1", "GRD1", "SEM1"]), ["PRG1", "GRD1", "SEM1", "SEM2", "XTRA"]);
  });

  it("picks the latest known term", () => {
    assert.equal(latestTerm(["PRG1", "SEM1", "GRD1", "XTRA"]), "SEM1");
    assert.equal(latestTerm(["XTRA"]), "XTRA");
    assert.equal(latestTerm([]), undefined);
  });
});

describe("labels and ids", () => {
  it("gives every row a distinct id", () => {
    assert.equal(new Set(ROWS.map(gradeRowId)).size, ROWS.length);
  });

  it("labels by teacher alone when that is unique", () => {
    assert.deepEqual(gradeRowLabels([ROWS[0], ROWS[1], ROWS[3]]), ["Alvarez", "Brooks", "Chen"]);
  });

  it("adds the course when a teacher appears twice", () => {
    assert.deepEqual(gradeRowLabels([ROWS[0], ROWS[1], ROWS[2]]), [
      "Alvarez · Algebra 1",
      "Brooks · Algebra 1",
      "Brooks · Geometry",
    ]);
  });

  it("adds term and school when teacher and course still repeat", () => {
    const labels = gradeRowLabels([ROWS[0], row({ term: "SEM2" }), row({ term: "SEM2", sc: 2 })]);
    assert.equal(new Set(labels).size, 3);
  });

  it("describes the selection in the chart title", () => {
    assert.equal(gradeChartTitle(emptyFilters()), "Grade Distribution by Teacher");
    assert.equal(
      gradeChartTitle(emptyFilters({ departments: ["MATH"], courses: ["Algebra 1"], terms: ["SEM1"], gender: ["F"], ell: ["Y"] })),
      "Grade Distribution by Teacher - MATH for Algebra 1 (SEM1) ELL: Y / Gender: Female"
    );
    assert.equal(
      gradeChartTitle(emptyFilters({ courses: ["Algebra 1", "Geometry"], departments: ["MATH", "ENG"] })),
      "Grade Distribution by Teacher - Multiple Departments for Multiple Courses"
    );
  });
});

describe("charts", () => {
  it("makes one heatmap cell per row and grade band", () => {
    const cells = gradeHeatmapCells([ROWS[0], ROWS[1]]);
    assert.equal(cells.length, 12);
    assert.deepEqual(cells[0], { label: "Alvarez", grade: "A", percent: 50, count: 5, total: 10 });
    assert.deepEqual(
      cells.slice(0, 6).map((c) => c.grade),
      ["A", "B", "C", "D", "F", "Other"]
    );
  });

  it("ends the heatmap scale at the largest share, rounded up, between 50 and 100", () => {
    const cell = (percent: number) => ({ label: "x", grade: "A", percent, count: 0, total: 0 });
    assert.equal(heatmapScaleMax([cell(12), cell(34)]), 50);
    assert.equal(heatmapScaleMax([cell(61)]), 70);
    assert.equal(heatmapScaleMax([cell(100)]), 100);
    assert.equal(heatmapScaleMax([]), 50);
  });

  it("stacks six bar series on one label per row", () => {
    const options = buildGradeBarOptions({ rows: [ROWS[1], ROWS[2]], title: "T", theme: "dark" });
    assert.equal(options.series.length, 6);
    assert.ok(options.series.every((s) => s.stacked && s.type === "bar"));
    assert.deepEqual(
      options.series.map((s) => s.yKey),
      ["otherPercent", "fPercent", "dPercent", "cPercent", "bPercent", "aPercent"]
    );
    const xKey = options.series[0].xKey;
    assert.deepEqual(
      options.data.map((d) => (d as Record<string, unknown>)[xKey]),
      ["Brooks · Algebra 1", "Brooks · Geometry"]
    );
    assert.equal(options.theme.baseTheme, "ag-sheets-dark");
  });

  it("escapes names in tooltips", () => {
    const options = buildGradeBarOptions({ rows: [row({ teacherName: "O'Neil <b>" })], title: "T" });
    const tip = options.series[5].tooltip.renderer({ datum: row({ teacherName: "O'Neil <b>" }) });
    assert.match(tip.content, /A share<\/span><span>50\.0%/);
    assert.match(tip.content, /Students with A<\/span><span>5</);
  });

  it("builds a heatmap of grade by row with a fixed-origin scale", () => {
    const options = buildGradeHeatmapOptions({ rows: ROWS.slice(0, 3), title: "T", theme: "light" });
    const series = options.series[0];
    assert.equal(series.type, "heatmap");
    assert.equal(series.xKey, "grade");
    assert.equal(series.yKey, "label");
    assert.equal(series.colorKey, "percent");
    assert.deepEqual(series.colorScale.domain, [0, 50]);
    assert.equal(series.colorScale.fills.length, 2);
    assert.equal(series.label.enabled, true);
    assert.equal(options.data.length, 18);
  });

  it("hides cell labels on very tall heatmaps and grows the chart with the rows", () => {
    const many = Array.from({ length: 80 }, (_, i) => row({ tn: String(i), teacherName: `T${i}` }));
    assert.equal(buildGradeHeatmapOptions({ rows: many, title: "T" }).series[0].label.enabled, false);
    assert.equal(gradeChartHeight("bars", 80), 500);
    assert.equal(gradeChartHeight("heatmap", 3), 320);
    assert.ok(gradeChartHeight("heatmap", 20) > gradeChartHeight("heatmap", 10));
    assert.equal(gradeChartHeight("heatmap", 500), 1600);
  });
});
