// Per-school colour themes: the site takes on the colours of the active school.
//
// Each school states two colours, taken from its page on www.slusd.us (the Elementor
// "primary" / "secondary" / "accent" colours) and checked against its logo:
//   - color: the header bar, buttons, links and selected things
//   - trim:  the line under the header and small highlights
// The page, cards and borders keep the lightness of the neutral set in app/globals.css
// but lean faintly toward the school colour (surfaceTokens), so a red school does not
// sit on a blue-grey page. Text and status colours are not changed.
//
// The light and dark values of the "School colours" tokens are worked out from those two
// colours here, and adjusted until text on them is readable (WCAG AA, 4.5:1), so a new
// school only needs its two colours. The root layout writes the active school's tokens
// into the page (schoolThemeCss); the district theme in globals.css is the fallback.

import type { ChartHue } from "./chartPalette";

export type LogoPlate = "white" | "color";

export type SchoolTheme = {
  /** for people reading this file; the app shows SchoolInfo.name */
  name: string;
  color: string;
  trim: string;
  /** the chart hue nearest the school colour; its charts start there (lib/chartPalette) */
  chartHue: ChartHue;
  /**
   * What the logo needs behind it to be seen. "white": a dark or see-through logo that
   * disappears on the coloured header. "color": a white logo that disappears on white
   * menus (it gets the school colour behind it there). None: the logo is a full badge.
   */
  logoPlate?: LogoPlate;
};

const SLVA: SchoolTheme = { name: "San Leandro Virtual Academy", color: "#060644", trim: "#FFC521", chartHue: "blue", logoPlate: "white" };

/** Keyed by Aeries school code (SchoolInfo.sc). The district (0) uses globals.css as is. */
export const SCHOOL_THEMES: Record<string, SchoolTheme> = {
  "2": { name: "Garfield Elementary", color: "#0A46B8", trim: "#FFD801", chartHue: "blue" },
  "3": { name: "Jefferson Elementary", color: "#3E0D90", trim: "#FFC521", chartHue: "violet", logoPlate: "white" },
  "4": { name: "Madison Elementary", color: "#952940", trim: "#CEAC61", chartHue: "red", logoPlate: "white" },
  "5": { name: "McKinley Elementary", color: "#DE3A15", trim: "#FDC522", chartHue: "orange" },
  "6": { name: "Monroe Elementary", color: "#0E4F90", trim: "#FFC521", chartHue: "blue", logoPlate: "white" },
  "7": { name: "Roosevelt Elementary", color: "#618025", trim: "#F4C528", chartHue: "green" },
  "8": { name: "Washington Elementary", color: "#4169E1", trim: "#82B422", chartHue: "blue" },
  "9": { name: "Halkin Elementary", color: "#0A3764", trim: "#FFC521", chartHue: "blue", logoPlate: "white" },
  "11": { name: "Bancroft Middle School", color: "#19125E", trim: "#D1AD4E", chartHue: "violet" },
  "12": { name: "Muir Middle School", color: "#A60012", trim: "#CB6873", chartHue: "red", logoPlate: "white" },
  "15": { name: "Lincoln High School", color: "#9F0E2D", trim: "#E9D5D9", chartHue: "red", logoPlate: "color" },
  "16": { name: "San Leandro High School", color: "#A3343A", trim: "#7FB6D9", chartHue: "red", logoPlate: "white" },
  "60": SLVA,
  "61": SLVA,
  "62": SLVA,
};

export function schoolThemeFor(sc: string | number | null | undefined): SchoolTheme | null {
  if (sc === null || sc === undefined) return null;
  return SCHOOL_THEMES[String(sc)] ?? null;
}

// ---------------------------------------------------------------------------
// Colour arithmetic
// ---------------------------------------------------------------------------

export type Hsl = { h: number; s: number; l: number };
type Rgb = [number, number, number];

export function hexToHsl(hex: string): Hsl {
  const value = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s: s * 100, l: l * 100 };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const sat = s / 100;
  const light = l / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = light - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

function luminance(color: Hsl): number {
  const [r, g, b] = hslToRgb(color).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrast(a: Hsl, b: Hsl): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE: Hsl = { h: 0, s: 0, l: 100 };
const AA = 4.5;

/** The colour made darker (or lighter) one step at a time until it reads against `against`. */
function untilReadable(color: Hsl, against: Hsl, step: -1 | 1): Hsl {
  let next = { ...color };
  while (contrast(next, against) < AA && next.l > 0 && next.l < 100) next = { ...next, l: next.l + step };
  return next;
}

/** "238 49% 33%": the channel form the tokens in globals.css use. */
export const channels = ({ h, s, l }: Hsl) => `${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%`;

export type SchoolTokens = Record<
  | "title"
  | "title-foreground"
  | "trim"
  | "trim-foreground"
  | "primary"
  | "primary-foreground"
  | "ring"
  | "background"
  | "card"
  | "popover"
  | "secondary"
  | "muted"
  | "accent"
  | "border"
  | "input",
  Hsl
>;

/**
 * The neutral surfaces of app/globals.css in the school's hue: the same lightness, and a
 * saturation low enough that they still read as grey (lower again in dark mode, where
 * colour shows more).
 */
function surfaceTokens(hue: number, mode: "light" | "dark") {
  const at = (s: number, l: number): Hsl => ({ h: hue, s, l });
  return mode === "light"
    ? {
        background: at(16, 93),
        card: at(30, 99),
        popover: at(0, 100),
        secondary: at(16, 91),
        muted: at(14, 92),
        accent: at(22, 90),
        border: at(12, 85),
        input: at(12, 74),
      }
    : {
        background: at(20, 8),
        card: at(16, 14),
        popover: at(16, 16),
        secondary: at(16, 21),
        muted: at(14, 20),
        accent: at(18, 24),
        border: at(12, 24),
        input: at(10, 40),
      };
}

/** Ink for text on a colour: near-black in the colour's own hue, or white, whichever reads. */
function inkOn(color: Hsl): Hsl {
  const dark: Hsl = { h: color.h, s: Math.min(color.s, 40), l: 12 };
  return contrast(dark, color) >= contrast(WHITE, color) ? dark : WHITE;
}

/** The "School colours" tokens for one school, for light and for dark mode. */
export function schoolTokens(theme: SchoolTheme): { light: SchoolTokens; dark: SchoolTokens } {
  const color = hexToHsl(theme.color);
  const trim = hexToHsl(theme.trim);
  const lightSurfaces = surfaceTokens(color.h, "light");
  const darkSurfaces = surfaceTokens(color.h, "dark");

  // Light: the school colour itself, darkened only if white text would not read on it.
  const title = untilReadable(color, WHITE, -1);

  // Dark: the header is a deep shade of the colour; buttons and links are a light tint
  // of it (a deep colour would vanish on the dark cards).
  const darkTitle: Hsl = { h: color.h, s: Math.min(color.s, 70), l: Math.min(Math.max(color.l * 0.7, 17), 24) };
  const tint = untilReadable({ h: color.h, s: Math.min(Math.max(color.s, 55), 90), l: 76 }, darkSurfaces.card, 1);
  // a trim colour too dark to show as a line on the dark page is lifted
  const darkTrim: Hsl = { ...trim, l: Math.max(trim.l, 55) };

  return {
    light: {
      title,
      "title-foreground": WHITE,
      trim,
      "trim-foreground": inkOn(trim),
      primary: untilReadable(title, lightSurfaces.card, -1),
      "primary-foreground": WHITE,
      ring: { ...title, l: Math.min(title.l + 12, 60) },
      ...lightSurfaces,
    },
    dark: {
      title: darkTitle,
      "title-foreground": WHITE,
      trim: darkTrim,
      "trim-foreground": inkOn(darkTrim),
      primary: tint,
      "primary-foreground": { h: color.h, s: Math.min(color.s, 45), l: 12 },
      ring: tint,
      ...darkSurfaces,
    },
  };
}

const declarations = (tokens: SchoolTokens) =>
  Object.entries(tokens)
    .map(([name, value]) => `--${name}:${channels(value)}`)
    .join(";");

/**
 * The CSS that puts a school's colours over the district theme, or "" for the district
 * and for a school with no theme. Built only from the constants above, so it is safe to
 * write into a <style> element.
 */
export function schoolThemeCss(sc: string | number | null | undefined): string {
  const theme = schoolThemeFor(sc);
  if (!theme) return "";
  const { light, dark } = schoolTokens(theme);
  return `:root{${declarations(light)}}.dark{${declarations(dark)}}`;
}
