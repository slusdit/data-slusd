import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SCHOOL_THEMES,
  channels,
  contrast,
  hexToHsl,
  schoolThemeCss,
  schoolThemeFor,
  schoolTokens,
  type Hsl,
} from "./schoolThemes";

const INK: Record<"light" | "dark", Hsl> = { light: { h: 232, s: 36, l: 14 }, dark: { h: 226, s: 40, l: 96 } };
const MUTED_INK: Record<"light" | "dark", Hsl> = { light: { h: 230, s: 14, l: 38 }, dark: { h: 228, s: 20, l: 72 } };

describe("colour arithmetic", () => {
  it("reads a hex colour as hue, saturation and lightness", () => {
    assert.equal(channels(hexToHsl("#2A2D7C")), "238 49% 33%");
    assert.equal(channels(hexToHsl("#FFFFFF")), "0 0% 100%");
    assert.equal(channels(hexToHsl("#000000")), "0 0% 0%");
  });

  it("measures contrast the WCAG way", () => {
    assert.equal(Math.round(contrast(hexToHsl("#000000"), hexToHsl("#FFFFFF"))), 21);
    assert.equal(contrast(hexToHsl("#777777"), hexToHsl("#777777")), 1);
  });
});

describe("school themes", () => {
  it("finds a theme by school code, as a number or a string", () => {
    assert.equal(schoolThemeFor(16)?.name, "San Leandro High School");
    assert.equal(schoolThemeFor("16")?.name, "San Leandro High School");
  });

  it("has no theme for the district or an unknown school", () => {
    assert.equal(schoolThemeFor(0), null);
    assert.equal(schoolThemeFor(999), null);
    assert.equal(schoolThemeFor(null), null);
    assert.equal(schoolThemeCss(0), "");
  });

  it("gives the three virtual academy schools one theme", () => {
    assert.equal(schoolThemeCss(60), schoolThemeCss(61));
    assert.equal(schoolThemeCss(60), schoolThemeCss(62));
  });

  for (const [sc, theme] of Object.entries(SCHOOL_THEMES)) {
    it(`${theme.name} (${sc}) is readable in light and dark`, () => {
      const { light, dark } = schoolTokens(theme);
      for (const [mode, tokens] of [
        ["light", light],
        ["dark", dark],
      ] as const) {
        const check = (a: Hsl, b: Hsl, what: string) =>
          assert.ok(contrast(a, b) >= 4.5, `${mode}: ${what} is ${contrast(a, b).toFixed(2)}:1`);
        check(tokens["title-foreground"], tokens.title, "header text");
        check(tokens["trim-foreground"], tokens.trim, "text on the trim colour");
        check(tokens["primary-foreground"], tokens.primary, "button text");
        check(tokens.primary, tokens.card, "links on a card");
        // the tinted surfaces still carry the site's text colours
        check(INK[mode], tokens.background, "text on the page");
        check(MUTED_INK[mode], tokens.background, "muted text on the page");
        check(MUTED_INK[mode], tokens.muted, "muted text on a muted block");
      }
      // the line under the header has to show against the dark page
      assert.ok(contrast(dark.trim, dark.background) >= 3, "dark: trim line against the page");
    });
  }

  it("writes the tokens for light and dark", () => {
    const css = schoolThemeCss(11);
    assert.match(css, /^:root\{--title:\d+ \d+% \d+%;/);
    assert.match(css, /\.dark\{--title:/);
    assert.ok(!css.includes("<"));
  });
});
