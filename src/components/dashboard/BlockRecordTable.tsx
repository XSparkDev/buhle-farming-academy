import type { ReactNode } from "react";
import { EditableRegister } from "./EditableRegister";
import { ReadOnlyField, type SummaryColumn } from "./RecordBlock";

export interface BlockColumn<T> {
  key: string;
  label: string;
  required?: boolean;
  wide?: boolean;
  /** The edit-mode input, shared with the old table form. */
  render: (row: T, patch: (value: never) => void) => ReactNode;
}

/**
 * A column-described register rendered as one compact block per record.
 *
 * The columns describe the edit inputs exactly as before; this component adds
 * the collapsed summary, plain-text read view, filters and the shared
 * one-open-record rules from EditableRegister.
 */
export function BlockRecordTable<T extends { id: string; createdAt?: string; updatedAt?: string }>({
  rows,
  columns,
  onChange,
  blank,
  addLabel,
  emptyText,
  summary,
  statusKey,
  filterKeys = [],
  ownerKey,
  dateKey,
  money = [],
  display = {},
  validate,
}: {
  rows: T[];
  columns: BlockColumn<T>[];
  onChange: (rows: T[]) => void;
  blank: () => T;
  addLabel: string;
  emptyText: string;
  /** 4 to 6 column keys for the collapsed row; the first one names the record. */
  summary: string[];
  statusKey?: string;
  filterKeys?: string[];
  ownerKey?: string;
  dateKey?: string;
  /** Keys shown with a rand prefix. */
  money?: string[];
  /** Read-view text for columns that are not a plain field. */
  display?: Record<string, (row: T) => ReactNode>;
  validate: (draft: T, others: T[]) => string[];
}) {
  const raw = (row: T, key: string) => (row as Record<string, unknown>)[key];

  function show(row: T, key: string): ReactNode {
    if (display[key]) return display[key](row);
    const value = raw(row, key);
    if (value === null || value === undefined || value === "") return "-";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "number") {
      const text = value.toLocaleString("en-ZA");
      return money.includes(key) ? `R ${text}` : text;
    }
    return String(value);
  }

  const labelFor = (key: string) => columns.find((column) => column.key === key)?.label ?? key;
  const distinct = (key: string) =>
    Array.from(new Set(rows.map((row) => String(raw(row, key) ?? "")).filter(Boolean))).sort();

  const summaryColumns: SummaryColumn<T>[] = summary.map((key) => ({
    key,
    label: labelFor(key),
    render: (row) => show(row, key),
  }));

  return (
    <EditableRegister<T>
      embedded
      title={addLabel}
      addLabel={addLabel}
      emptyText={emptyText}
      rows={rows}
      onChange={onChange}
      blank={() => ({ ...blank(), createdAt: new Date().toISOString() })}
      columns={summaryColumns}
      nameFor={(row) => `"${String(raw(row, summary[0]) || "this record")}"`}
      validate={validate}
      searchKeys={columns.map((column) => column.key)}
      statusKey={statusKey}
      statuses={statusKey ? distinct(statusKey) : []}
      ownerKey={ownerKey}
      owners={ownerKey ? distinct(ownerKey) : []}
      dateKey={dateKey}
      extraFields={filterKeys.map((key) => ({ key, label: labelFor(key), options: distinct(key) }))}
      editFields={(draft, patch) => (
        <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 sm:col-span-2 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-3">
          {columns.map((column) => (
            <div key={column.key} className={column.wide ? "sm:col-span-2 lg:col-span-3" : ""}>
              {column.render(draft, (value) => patch(value as Partial<T>))}
            </div>
          ))}
        </div>
      )}
      readOnly={(row) => (
        <>
          {columns
            .filter((column) => !summary.includes(column.key) && column.key !== statusKey)
            .map((column) => (
              <ReadOnlyField key={column.key} label={column.label} value={show(row, column.key)} />
            ))}
        </>
      )}
    />
  );
}
