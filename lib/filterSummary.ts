// Turns an AG Grid filter model into short labels for the report page's filter chips,
// e.g. { Grade: { filterType: "set", values: ["9", "10"] } } -> "Grade: 9, 10".

export type FilterChip = {
  /** column id, used to clear just this filter */
  colId: string;
  /** the column's header text */
  column: string;
  /** what the filter keeps */
  summary: string;
};

type SimpleCondition = {
  filterType?: string;
  type?: string;
  filter?: unknown;
  filterTo?: unknown;
  dateFrom?: string | null;
  dateTo?: string | null;
  values?: unknown[];
};
type CombinedCondition = { operator?: string; conditions?: SimpleCondition[] };

const OPERATORS: Record<string, string> = {
  equals: "=",
  notEqual: "≠",
  lessThan: "<",
  lessThanOrEqual: "≤",
  greaterThan: ">",
  greaterThanOrEqual: "≥",
  contains: "contains",
  notContains: "does not contain",
  startsWith: "starts with",
  endsWith: "ends with",
};

/** How many set-filter values to spell out before saying "N selected". */
const LIST_VALUES_UP_TO = 3;

const show = (value: unknown) => (value === null || value === undefined || value === "" ? "(blank)" : String(value));
const dateOnly = (value: string | null | undefined) => (value ?? "").split(" ")[0];

function summarizeSimple(condition: SimpleCondition): string {
  if (condition.filterType === "set" || Array.isArray(condition.values)) {
    const values = condition.values ?? [];
    if (values.length === 0) return "nothing selected";
    return values.length <= LIST_VALUES_UP_TO ? values.map(show).join(", ") : `${values.length} selected`;
  }

  const isDate = condition.filterType === "date";
  const from = isDate ? dateOnly(condition.dateFrom) : show(condition.filter);
  const to = isDate ? dateOnly(condition.dateTo) : show(condition.filterTo);

  switch (condition.type) {
    case "blank":
      return "is blank";
    case "notBlank":
      return "is not blank";
    case "inRange":
      return `${from} to ${to}`;
    default: {
      const operator = OPERATORS[condition.type ?? ""] ?? condition.type ?? "";
      return `${operator} ${from}`.trim();
    }
  }
}

export function summarizeFilter(model: unknown): string {
  if (!model || typeof model !== "object") return "filtered";
  const combined = model as CombinedCondition;
  if (Array.isArray(combined.conditions) && combined.conditions.length > 0) {
    const joiner = combined.operator === "OR" ? " or " : " and ";
    return combined.conditions.map(summarizeSimple).join(joiner);
  }
  return summarizeSimple(model as SimpleCondition);
}

/** One chip per filtered column, in the model's order. */
export function filterChips(
  model: Record<string, unknown> | null | undefined,
  headerName: (colId: string) => string | undefined = () => undefined
): FilterChip[] {
  return Object.entries(model ?? {}).map(([colId, columnModel]) => ({
    colId,
    column: headerName(colId) ?? colId,
    summary: summarizeFilter(columnModel),
  }));
}
