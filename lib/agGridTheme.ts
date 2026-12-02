/**
 * Shared AG Grid themes (Theming API). Two looks, so a theme change is made in
 * one place:
 *  - data grids (reports, grade distribution, interventions): Quartz, with the
 *    dark-blue colour scheme in dark mode
 *  - admin grids (users, reports, fragments, audit log): Quartz tinted to match
 *    the admin cards
 *
 * The theme objects are module constants so every grid shares one instance and
 * AG Grid injects each theme's CSS once.
 */
import { colorSchemeDarkBlue, themeQuartz, type Theme } from "ag-grid-community";

const dataGridLight: Theme = themeQuartz;
const dataGridDark: Theme = themeQuartz.withPart(colorSchemeDarkBlue);

const adminGridLight: Theme = themeQuartz.withParams({
  backgroundColor: "#fff",
  foregroundColor: "#000",
  headerBackgroundColor: "#f3f4f6",
  oddRowBackgroundColor: "#fff",
  headerTextColor: "#000",
});

const adminGridDark: Theme = themeQuartz.withParams({
  backgroundColor: "#1f2937",
  foregroundColor: "#fff",
  headerBackgroundColor: "#374151",
  oddRowBackgroundColor: "#1f2937",
  headerTextColor: "#fff",
});

/** `resolvedTheme` comes from next-themes' useTheme(). */
export function dataGridTheme(resolvedTheme: string | undefined): Theme {
  return resolvedTheme === "dark" ? dataGridDark : dataGridLight;
}

export function adminGridTheme(resolvedTheme: string | undefined): Theme {
  return resolvedTheme === "dark" ? adminGridDark : adminGridLight;
}
