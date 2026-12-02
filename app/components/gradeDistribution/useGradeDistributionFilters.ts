"use client";

// Filter state for the grade distribution page.
//
// Holds every dropdown's selection in one object, re-queries the server when a scope
// filter changes (see lib/gradeDistribution for the two kinds of filter) and works
// out which rows and dropdown options to show. The rules themselves live in
// lib/gradeDistribution, where they are unit tested.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { aggregateTeacherGradeSummaries } from "@/lib/syncGradeDistribution";
import {
  applyClientFilters,
  canQuery,
  emptyFilters,
  facetOptions,
  hasRequiredSelection,
  latestTerm,
  pruneClientSelections,
  scopeKey,
  sortTerms,
  toQueryParams,
  type GradeFilterKey,
  type GradeFilters,
  type GradeRow,
} from "@/lib/gradeDistribution";

export type FilterItem = { id: string; label: string; logo?: string };

export type GradeFilterChoices = {
  /** newest first */
  schoolYears: string[];
  /** terms with grades in each school year; when absent the terms in the loaded rows are offered */
  termsByYear?: Record<string, string[]>;
  schools: FilterItem[];
  periods: string[];
  gender: string[];
  ell: string[];
  specialEd: string[];
  ard: string[];
};

type Args = {
  /** rows the page was rendered with: the default year and term, for every school the user can see */
  initialRows: GradeRow[];
  initialFilters: GradeFilters;
  choices: GradeFilterChoices;
};

const toItems = (values: string[], label: (value: string) => string = (v) => v): FilterItem[] =>
  values.map((value) => ({ id: value, label: label(value) }));

const genderLabel = (value: string) => (value === "M" ? "Male" : value === "F" ? "Female" : value);

export function useGradeDistributionFilters({ initialRows, initialFilters, choices }: Args) {
  const [filters, setFilters] = useState<GradeFilters>(initialFilters);
  // `rows` answers the query identified by `loadedKey`. The initial rows cover the
  // initial selection (they hold every school; schools are also filtered client side).
  const [loaded, setLoaded] = useState<{ key: string; rows: GradeRow[] }>(() => ({
    key: scopeKey(initialFilters),
    rows: initialRows,
  }));
  const inFlightKey = useRef<string | null>(null);

  const key = scopeKey(filters);
  const queryable = canQuery(filters);
  const isFetching = queryable && key !== loaded.key;

  useEffect(() => {
    if (!queryable || key === loaded.key || inFlightKey.current === key) return;
    inFlightKey.current = key;

    const finish = (rows: GradeRow[]) => {
      // a newer selection has been requested since; let that one answer
      if (inFlightKey.current !== key) return;
      inFlightKey.current = null;
      setLoaded({ key, rows });
      // An empty answer keeps the selections: the page says nothing matched, and
      // undoing the last change brings the same view back.
      if (rows.length === 0) return;
      setFilters((current) => pruneClientSelections(current, applyClientFilters(rows, withoutClientFilters(current))));
    };

    aggregateTeacherGradeSummaries(toQueryParams(filters))
      .then((data) => finish((data ?? []) as GradeRow[]))
      .catch((error) => {
        console.error("Error loading grade distribution:", error);
        if (inFlightKey.current === key) toast.error("Could not load grades for these filters");
        finish([]);
      });
  }, [filters, key, queryable, loaded.key]);

  const setFilter = useCallback(
    (name: GradeFilterKey, values: string[]) => {
      setFilters((current) => {
        const next = { ...current, [name]: values };
        // a term that has no grades in the newly chosen year would show nothing:
        // move to that year's latest term instead
        if (name === "schoolYear" && values.length > 0) {
          const terms = choices.termsByYear?.[values[0]];
          if (terms && terms.length > 0 && !current.terms.some((term) => terms.includes(term))) {
            const latest = latestTerm(terms);
            next.terms = latest ? [latest] : [];
          }
        }
        return next;
      });
    },
    [choices.termsByYear]
  );

  /** Clear every filter; the school year goes back to the most recent. */
  const resetFilters = useCallback(() => {
    setFilters(emptyFilters({ schoolYear: choices.schoolYears.slice(0, 1) }));
  }, [choices.schoolYears]);

  // Rows for the grid and chart. While a query is running the previous rows stay on
  // screen under the loading overlay.
  const rows = useMemo(
    () => (queryable ? applyClientFilters(loaded.rows, filters) : []),
    [queryable, loaded.rows, filters]
  );

  const items = useMemo(() => {
    const scopeRows = queryable ? loaded.rows : [];
    const year = filters.schoolYear[0];
    const knownTerms = year ? choices.termsByYear?.[year] : undefined;
    const terms = sortTerms([
      ...(knownTerms ?? Object.values(choices.termsByYear ?? {}).flat()),
      ...(knownTerms ? [] : loaded.rows.map((row) => row.term)),
      ...filters.terms,
    ]);
    return {
      schoolYear: toItems(choices.schoolYears),
      terms: toItems(terms),
      schools: choices.schools,
      periods: toItems(choices.periods),
      gender: toItems(choices.gender, genderLabel),
      ell: toItems(choices.ell),
      specialEd: toItems(choices.specialEd),
      ard: toItems(choices.ard),
      departments: toItems(facetOptions(scopeRows, filters, "departments")),
      courses: toItems(facetOptions(scopeRows, filters, "courses")),
      teachers: toItems(facetOptions(scopeRows, filters, "teachers")),
    } satisfies Record<GradeFilterKey, FilterItem[]>;
  }, [choices, filters, loaded.rows, queryable]);

  return {
    filters,
    setFilter,
    resetFilters,
    items,
    rows,
    isFetching,
    /** a term and a school are chosen, so courses and teachers can be listed */
    canPickCourses: queryable,
    /** enough is chosen to show the chart and grid */
    isReady: hasRequiredSelection(filters),
  };
}

function withoutClientFilters(filters: GradeFilters): GradeFilters {
  return { ...filters, departments: [], courses: [], teachers: [] };
}
