import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { abbreviateLabel, buildChartOptions, formatAxisNumber, parseYKeys } from "./chartOptions";

const rows = [
  { School: "Garfield", SC: "1", Tardy: 5, Absent: "2" },
  { School: "Garfield", SC: "1", Tardy: 3, Absent: "1" },
  { School: "SLVA Elementary", SC: "2", Tardy: 7, Absent: "4" },
];

describe("parseYKeys", () => {
  it("splits, trims and drops blanks", () => {
    assert.deepEqual(parseYKeys(" Tardy, Absent ,"), ["Tardy", "Absent"]);
    assert.deepEqual(parseYKeys(null), []);
    assert.deepEqual(parseYKeys(""), []);
  });
});

describe("abbreviateLabel", () => {
  it("shortens SLVA schools and ISO dates", () => {
    assert.equal(abbreviateLabel("SLVA Elementary"), "SLVA-E");
    assert.equal(abbreviateLabel("2026-01-05"), "1/5");
  });
  it("truncates long labels only when asked", () => {
    assert.equal(abbreviateLabel("Washington Manor"), "Washington Manor");
    assert.equal(abbreviateLabel("Washington Manor", true), "Washington...");
  });
});

describe("formatAxisNumber", () => {
  it("uses K and M suffixes", () => {
    assert.equal(formatAxisNumber(950), 950);
    assert.equal(formatAxisNumber(12000), "12K");
    assert.equal(formatAxisNumber(2500000), "2.5M");
  });
});

describe("buildChartOptions", () => {
  it("builds one cartesian series per y key and sums rows per category", () => {
    const options: any = buildChartOptions({
      rows,
      title: "Attendance",
      xKey: "School",
      yKey: "Tardy, Absent",
      type: "bar",
      stacked: true,
      theme: "dark",
      height: 400,
    });
    assert.equal(options.theme, "ag-polychroma-dark");
    assert.equal(options.title.text, "Attendance");
    assert.equal(options.series.length, 2);
    assert.deepEqual(
      options.series.map((s: any) => [s.type, s.xKey, s.yKey, s.stacked, s.cornerRadius]),
      [
        ["bar", "School", "Tardy", true, 4],
        ["bar", "School", "Absent", true, 4],
      ]
    );
    assert.equal(options.data.length, 2);
    assert.equal(options.data[0].Tardy, 8);
    assert.equal(options.data[0].Absent, 3);
    assert.equal(options.data[1].School, "SLVA-E");
    assert.equal(options.legend.enabled, true);
    assert.equal(options.legend.position, "bottom");
  });

  it("only passes stacked to series types that stack", () => {
    const scatter: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "scatter", stacked: true, height: 400 });
    assert.equal("stacked" in scatter.series[0], false);
    const area: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "area", stacked: true, height: 400 });
    assert.equal(area.series[0].stacked, true);
  });

  it("omits cornerRadius for non-bar series and hides a single-series legend", () => {
    const options: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "line", height: 400 });
    assert.equal(options.series[0].type, "line");
    assert.equal("cornerRadius" in options.series[0], false);
    assert.equal(options.legend.enabled, false);
    assert.equal(options.theme, "ag-polychroma");
  });

  it("builds a pie series for pie and donut, on compact cards too", () => {
    const pie: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "pie", height: 220 });
    assert.equal(pie.series.length, 1);
    assert.equal(pie.series[0].type, "pie");
    assert.equal(pie.series[0].angleKey, "Tardy");
    assert.equal(pie.series[0].legendItemKey, "School");
    // innerRadiusRatio is not a pie option in AG Charts 14 (it warns and is ignored)
    assert.equal("innerRadiusRatio" in pie.series[0], false);
    assert.equal(pie.axes, undefined);

    const donut: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "DONUT", height: 400 });
    assert.equal(donut.series[0].type, "donut");
    assert.equal(donut.series[0].angleKey, "Tardy");
    assert.equal(donut.series[0].innerRadiusRatio, 0.5);
  });

  it("uses the compact layout below 300px: no title, truncated labels, legend on the right", () => {
    const options: any = buildChartOptions({
      rows: [{ School: "Washington Manor", A: 1, B: 2 }],
      title: "Hidden",
      xKey: "School",
      yKey: "A,B",
      height: 220,
    });
    assert.equal(options.title, undefined);
    assert.equal(options.data[0].School, "Washington...");
    assert.equal(options.legend.position, "right");
    assert.equal(options.series[0].type, "bar");
  });

  it("copes with missing rows and keys", () => {
    const options: any = buildChartOptions({ rows: null });
    assert.deepEqual(options.data, []);
    assert.deepEqual(options.series, []);
    assert.equal(options.height, undefined);
  });
});

describe("buildChartOptions interactivity", () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ Day: `D${i}`, Tardy: i }));

  it("enables zoom (without wheel zoom) and the y crosshair on full-size charts", () => {
    const options: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", height: 400 });
    assert.deepEqual(options.zoom, { enabled: true, enableScrolling: false, enableSelecting: true });
    assert.deepEqual(options.axes.y.crosshair, { enabled: true });
    assert.equal(options.navigator, undefined);
  });

  it("adds a navigator only when there are many categories", () => {
    const options: any = buildChartOptions({ rows: many, xKey: "Day", yKey: "Tardy", height: 400 });
    assert.deepEqual(options.navigator, { enabled: true });
  });

  it("leaves compact dashboard cards non-interactive", () => {
    const options: any = buildChartOptions({ rows: many, xKey: "Day", yKey: "Tardy", height: 220 });
    assert.equal(options.zoom, undefined);
    assert.equal(options.navigator, undefined);
    assert.equal(options.axes.y.crosshair, undefined);
  });

  it("does not add cartesian interactivity to pie charts", () => {
    const options: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "pie", height: 400 });
    assert.equal(options.zoom, undefined);
    assert.equal(options.navigator, undefined);
  });
});

describe("buildChartOptions heatmap", () => {
  it("unpivots the y columns into cells on two category axes", () => {
    const options: any = buildChartOptions({
      rows,
      xKey: "School",
      yKey: "Tardy, Absent",
      type: "heatmap",
      height: 400,
    });
    assert.equal(options.series.length, 1);
    assert.equal(options.series[0].type, "heatmap");
    assert.equal(options.series[0].xKey, "School");
    assert.equal(options.series[0].yKey, "__measure");
    assert.equal(options.series[0].colorKey, "__value");
    assert.equal(options.axes.y.type, "category");
    assert.equal(options.gradientLegend.enabled, true);
    assert.equal(options.zoom, undefined);
    // 2 schools x 2 measures, duplicates summed, SLVA name abbreviated
    assert.deepEqual(options.data, [
      { School: "Garfield", __measure: "Tardy", __value: 8 },
      { School: "Garfield", __measure: "Absent", __value: 3 },
      { School: "SLVA-E", __measure: "Tardy", __value: 7 },
      { School: "SLVA-E", __measure: "Absent", __value: 4 },
    ]);
  });

  it("hides cell labels and the gradient legend on compact cards", () => {
    const options: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "heatmap", height: 220 });
    assert.equal(options.series[0].label.enabled, false);
    assert.equal(options.gradientLegend.enabled, false);
  });
});

describe("buildChartOptions box plot", () => {
  it("builds one box series per y key from the spread of the raw rows", () => {
    const options: any = buildChartOptions({
      rows,
      xKey: "School",
      yKey: "Tardy",
      type: "box-plot",
      height: 400,
    });
    assert.equal(options.series.length, 1);
    const s = options.series[0];
    assert.equal(s.type, "box-plot");
    assert.deepEqual(
      [s.xKey, s.minKey, s.q1Key, s.medianKey, s.q3Key, s.maxKey],
      ["School", "Tardy__min", "Tardy__q1", "Tardy__median", "Tardy__q3", "Tardy__max"]
    );
    // Garfield has two rows (5 and 3): not summed to 8
    assert.equal(options.data[0].School, "Garfield");
    assert.equal(options.data[0].Tardy__min, 3);
    assert.equal(options.data[0].Tardy__median, 4);
    assert.equal(options.data[0].Tardy__max, 5);
    assert.equal(options.axes.y.type, "number");
    assert.equal(options.zoom.enabled, true);
  });

  it("accepts the boxplot spelling", () => {
    const options: any = buildChartOptions({ rows, xKey: "School", yKey: "Tardy", type: "BoxPlot", height: 400 });
    assert.equal(options.series[0].type, "box-plot");
  });
});
