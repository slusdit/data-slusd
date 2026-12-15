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

// Every colour is a token from app/globals.css, so the grids follow light and dark and the
// active school's theme (lib/schoolThemes) without a rebuild. AG Grid writes these into
// its own CSS variables and mixes its other colours from them in CSS.
const token = (name: string) => `hsl(var(--${name}))`;
const COLORS = {
  surface: token("card"),
  header: token("muted"),
  border: token("border"),
  ink: token("card-foreground"),
  accent: token("primary"),
};
const LIGHT = COLORS;
const DARK = COLORS;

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
