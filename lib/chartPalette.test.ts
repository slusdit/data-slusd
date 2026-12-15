import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CHART_HUES, chartPalette } from "./chartPalette";
import { SCHOOL_THEMES } from "./schoolThemes";

describe("chartPalette", () => {
  it("starts at blue when no lead hue is given or it is unknown", () => {
    assert.equal(chartPalette(null, "light")[0], "#257de0");
    assert.equal(chartPalette("teal", "light")[0], "#257de0");
  });

  it("starts at the lead hue and keeps the order going round", () => {
    const blue = chartPalette("blue", "light");
    const red = chartPalette("red", "light");
    assert.equal(red[0], "#ec4647");
    assert.equal(red[1], blue[0]);
    assert.deepEqual([...red].sort(), [...blue].sort());
  });

  it("has eight different colours in each mode, and dark differs from light", () => {
    for (const mode of ["light", "dark"]) assert.equal(new Set(chartPalette("green", mode)).size, 8);
    assert.notDeepEqual(chartPalette("blue", "dark"), chartPalette("blue", "light"));
  });

  it("every school names a hue the palette has", () => {
    for (const theme of Object.values(SCHOOL_THEMES)) assert.ok(CHART_HUES.includes(theme.chartHue), theme.name);
  });
});
