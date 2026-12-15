/**
 * Shared AG Grid themes (Theming API). Two looks, so a theme change is made in
 * one place:
 *  - data grids (reports, grade distribution, interventions)
 *  - admin grids (users, reports, fragments, audit log)
 * Both are Quartz in the site's card colours; they are kept apart so either can change.
 *
 * The theme objects are module constants so every grid shares one instance and
 * AG Grid injects each theme's CSS once.
 */
import { colorSchemeDarkBlue, themeQuartz, type Theme } from "ag-grid-community";

// Hex copies of the neutral tokens in app/globals.css (--card, --muted, --border). The
// accent (selection, checkboxes, focus) follows --primary, so it changes with the
// active school's theme (lib/schoolThemes).
const ACCENT = "hsl(var(--primary))";
const LIGHT = { surface: "#fcfcfe", header: "#eef0f7", border: "#d0d5e2", ink: "#171a31", accent: ACCENT };
const DARK = { surface: "#1a1c2d", header: "#282a3e", border: "#31344a", ink: "#f1f3f9", accent: ACCENT };

const dataGridLight: Theme = themeQuartz.withParams({
  backgroundColor: LIGHT.surface,
  foregroundColor: LIGHT.ink,
  headerBackgroundColor: LIGHT.header,
  borderColor: LIGHT.border,
  accentColor: LIGHT.accent,
  wrapperBorderRadius: 12,
});
const dataGridDark: Theme = themeQuartz.withPart(colorSchemeDarkBlue).withParams({
  backgroundColor: DARK.surface,
  foregroundColor: DARK.ink,
  headerBackgroundColor: DARK.header,
  borderColor: DARK.border,
  accentColor: DARK.accent,
  wrapperBorderRadius: 12,
});

const adminGridLight: Theme = themeQuartz.withParams({
  backgroundColor: LIGHT.surface,
  foregroundColor: LIGHT.ink,
  headerBackgroundColor: LIGHT.header,
  oddRowBackgroundColor: LIGHT.surface,
  headerTextColor: LIGHT.ink,
  borderColor: LIGHT.border,
  accentColor: LIGHT.accent,
  wrapperBorderRadius: 12,
});

const adminGridDark: Theme = themeQuartz.withPart(colorSchemeDarkBlue).withParams({
  backgroundColor: DARK.surface,
  foregroundColor: DARK.ink,
  headerBackgroundColor: DARK.header,
  oddRowBackgroundColor: DARK.surface,
  headerTextColor: DARK.ink,
  borderColor: DARK.border,
  accentColor: DARK.accent,
  wrapperBorderRadius: 12,
});

/** `resolvedTheme` comes from next-themes' useTheme(). */
export function dataGridTheme(resolvedTheme: string | undefined): Theme {
  return resolvedTheme === "dark" ? dataGridDark : dataGridLight;
}

export function adminGridTheme(resolvedTheme: string | undefined): Theme {
  return resolvedTheme === "dark" ? adminGridDark : adminGridLight;
}
