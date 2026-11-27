import type { ReactNode } from "react";
import { RegisterFilterBar } from "./RegisterFilterBar";
import { useRegisterFilter } from "./useRegisterFilter";

/**
 * Display-only filtering for a read table: search, optional status, owner and
 * date range, Clear and "Showing x of y". The rows behind it never change.
 */
export function FilteredTable<T>({
  rows,
  searchLabel,
  textOf,
  statusOf,
  ownerOf,
  dateOf,
  children,
}: {
  rows: readonly T[];
  searchLabel: string;
  textOf: (row: T) => string;
  statusOf?: (row: T) => string;
  ownerOf?: (row: T) => string;
  dateOf?: (row: T) => string;
  children: (rows: T[]) => ReactNode;
}) {
  const wrapped = rows.map((row) => ({
    row,
    text: textOf(row),
    status: statusOf?.(row) ?? "",
    owner: ownerOf?.(row) ?? "",
    date: dateOf?.(row) ?? "",
  }));
  const filter = useRegisterFilter(wrapped, {
    searchKeys: ["text"],
    statusKey: "status",
    ownerKey: "owner",
    dateKey: "date",
  });
  const distinct = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort();

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Inset from the card edge; the table below runs the full width. */}
      <div className="px-4 pt-4">
      <RegisterFilterBar
        filter={filter.filter}
        setFilter={filter.setFilter}
        onClear={filter.clear}
        showing={filter.filtered.length}
        total={rows.length}
        statuses={statusOf ? distinct(wrapped.map((item) => item.status)) : []}
        owners={ownerOf ? distinct(wrapped.map((item) => item.owner)) : []}
        showDates={Boolean(dateOf)}
        searchLabel={searchLabel}
      />
      </div>
      {children(filter.filtered.map((item) => item.row))}
    </div>
  );
}
