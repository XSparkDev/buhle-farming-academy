import type { ReactNode } from "react";
import { EditableRegister } from "./EditableRegister";
import type { SummaryColumn } from "./RecordBlock";
import type { RecordField } from "./recordLayout";
import { formatIfDate, formatMoney } from "../../data/format";

export interface RecordGroupKeys {
  title: string;
  keys: string[];
}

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
  groups,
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
  /** The record's titled groups, as lists of column keys in display order. */
  groups: RecordGroupKeys[];
}) {
  const raw = (row: T, key: string) => (row as Record<string, unknown>)[key];

  function show(row: T, key: string): ReactNode {
    if (display[key]) return display[key](row);
    const value = raw(row, key);
    if (value === null || value === undefined || value === "") return "-";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "number") {
      const text = value.toLocaleString("en-ZA");
      return money.includes(key) ? formatMoney(value) : text;
    }
    return formatIfDate(String(value));
  }

  const labelFor = (key: string) => columns.find((column) => column.key === key)?.label ?? key;
  const distinct = (key: string) =>
    Array.from(new Set(rows.map((row) => String(raw(row, key) ?? "")).filter(Boolean))).sort();

  // A column is numeric if it is money or holds numbers.
  const isNumeric = (key: string) => money.includes(key) || rows.some((row) => typeof raw(row, key) === "number");
  const summaryColumns: SummaryColumn<T>[] = summary.map((key) => ({
    key,
    label: labelFor(key),
    align: isNumeric(key) ? "right" : undefined,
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
      layout={(record, patch) => {
        const field = (key: string): RecordField => {
          const column = columns.find((c) => c.key === key)!;
          return {
            label: column.label,
            view: show(record, key),
            edit: column.render(record, (value) => patch(value as Partial<T>)),
            wide: column.wide,
          };
        };
        // A column left out of the groups is still shown, never lost.
        const listed = new Set(groups.flatMap((group) => group.keys));
        const rest = columns.filter((c) => !listed.has(c.key)).map((c) => c.key);
        return [...groups, ...(rest.length ? [{ title: "More", keys: rest }] : [])].map((group) => ({
          title: group.title,
          fields: group.keys.filter((key) => columns.some((c) => c.key === key)).map(field),
        }));
      }}
    />
  );
}
