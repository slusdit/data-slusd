"use client";

// A report's rows as a list of cards, for phone-width screens where a wide table means
// scrolling sideways through every row. Each card leads with the column that names the
// row and lists the rest as label/value pairs. The table stays one tap away.
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import EmptyState from "@/app/components/EmptyState";
import { StudentLink } from "@/app/components/StudentPanel";
import {
  CARD_FIELD_LIMIT,
  CARD_PAGE_SIZE,
  cardColumns,
  cardTitleColumn,
  formatCardValue,
  rowStudentKey,
  searchRows,
  type ReportRow,
} from "@/lib/reportCards";

type Props = {
  rows: ReportRow[];
  hiddenColumns?: string[];
  /** the report's totals row, shown as a last card */
  totals?: ReportRow | null;
};

function Fields({ row, columns }: { row: ReportRow; columns: string[] }) {
  const student = rowStudentKey(row);
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
      {columns.map((column) => {
        const value = formatCardValue(row[column], column);
        return (
          <div key={column} className="min-w-0">
            <dt className="truncate text-xs text-muted-foreground">{column}</dt>
            <dd className="break-words font-medium">
              {student && student.column === column ? <StudentLink sc={student.sc} id={student.id} /> : value || "—"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default function ReportCardList({ rows, hiddenColumns = [], totals }: Props) {
  const [search, setSearch] = useState("");
  const [shownCount, setShownCount] = useState(CARD_PAGE_SIZE);

  const columns = useMemo(() => cardColumns(rows, hiddenColumns), [rows, hiddenColumns]);
  const titleColumn = useMemo(() => cardTitleColumn(columns, rows), [columns, rows]);
  const fieldColumns = useMemo(() => columns.filter((column) => column !== titleColumn), [columns, titleColumn]);
  const matches = useMemo(() => searchRows(rows, columns, search), [rows, columns, search]);
  const shown = matches.slice(0, shownCount);

  return (
    <div className="space-y-3 p-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setShownCount(CARD_PAGE_SIZE);
          }}
          placeholder="Search these rows..."
          aria-label="Search the rows of this report"
          className="pl-9"
        />
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {search.trim()
          ? `${matches.length.toLocaleString()} of ${rows.length.toLocaleString()} rows match`
          : `${rows.length.toLocaleString()} rows`}
      </p>

      {matches.length === 0 ? (
        <EmptyState icon={<Search />} title="No rows match" description={`Nothing in this report matches "${search.trim()}".`}>
          <Button variant="outline" size="sm" onClick={() => setSearch("")}>
            Clear the search
          </Button>
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {shown.map((row, index) => (
            <li key={index} className="rounded-xl border border-border/70 bg-card p-3 shadow-card">
              {titleColumn && (
                <h3 className="mb-2 break-words text-base font-semibold">
                  {formatCardValue(row[titleColumn], titleColumn) || "—"}
                </h3>
              )}
              <Fields row={row} columns={fieldColumns.slice(0, CARD_FIELD_LIMIT)} />
              {fieldColumns.length > CARD_FIELD_LIMIT && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-primary">
                    {fieldColumns.length - CARD_FIELD_LIMIT} more field{fieldColumns.length - CARD_FIELD_LIMIT === 1 ? "" : "s"}
                  </summary>
                  <div className="mt-2">
                    <Fields row={row} columns={fieldColumns.slice(CARD_FIELD_LIMIT)} />
                  </div>
                </details>
              )}
            </li>
          ))}
          {totals && !search.trim() && shown.length === matches.length && (
            <li className="rounded-lg border-2 bg-muted/40 p-3">
              <h3 className="mb-2 text-base font-semibold">Totals</h3>
              <Fields
                row={totals}
                columns={fieldColumns.filter((column) => totals[column] !== null && totals[column] !== undefined && totals[column] !== "")}
              />
            </li>
          )}
        </ul>
      )}

      {shown.length < matches.length && (
        <Button variant="outline" className="w-full" onClick={() => setShownCount((count) => count + CARD_PAGE_SIZE)}>
          Show {Math.min(CARD_PAGE_SIZE, matches.length - shown.length)} more ({(matches.length - shown.length).toLocaleString()} left)
        </Button>
      )}
    </div>
  );
}
