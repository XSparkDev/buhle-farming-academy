import { isValidElement, useEffect, useId, useRef, type ReactNode } from "react";
import { EditFieldGrid, ReadOnlyFieldGrid } from "./ReadOnlyFieldGrid";
import { isEmpty, withRecordDates, type RecordGroup } from "./recordLayout";
import { MAX_COLUMNS, ROW } from "./recordRow";
import { PencilIcon } from "./PencilIcon";
import { StatusChip, type ChipTone } from "./StatusChip";
import { useEscape } from "../common/useEscape";
import { formatTimestamp } from "../../data/format";

export interface SummaryColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  /** Numbers and money line up on the right. */
  align?: "right";
}

/** Column headings above a register, on the same widths as its rows. */
export function RecordHeaderRow<T>({
  columns,
  badgeLabel,
  statusLabel,
}: {
  columns: SummaryColumn<T>[];
  badgeLabel?: string;
  statusLabel?: string;
}) {
  return (
    <div
      aria-hidden="true"
      data-testid="record-header"
      className={`${ROW.frame} sticky top-0 z-10 hidden rounded-xl border border-ink/10 bg-white py-2 ${ROW.heading} sm:flex`}
    >
      <span className={ROW.main}>
        <span className={ROW.chevron} />
        {columns.map((column, index) => (
          <span
            key={column.key}
            className={`truncate ${index === 0 ? ROW.first : ROW.column(index - 1)} ${column.align === "right" ? ROW.right : ""}`}
          >
            {column.label}
          </span>
        ))}
      </span>
      {badgeLabel !== undefined && <span className={ROW.badge}>{badgeLabel}</span>}
      {statusLabel !== undefined && <span className={ROW.status}>{statusLabel}</span>}
      <span className={ROW.pencil} />
    </div>
  );
}

/** An empty value looks the same everywhere. Zero is a value. */
const shown = (value: ReactNode) => (isEmpty(value) ? "-" : value);

/** The words inside a rendered column, so a control can be named after its record. */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className={`transition-transform duration-200 ${open ? "rotate-90" : ""}`}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/** One slim row per record. Collapsed = 4-6 key columns + status + pencil;
 *  expanded = read-only text; edit = inputs with Save/Cancel for this block. */
export function RecordBlock<T extends { id: string }>({
  row,
  index,
  name,
  summaryColumns,
  status,
  statusTone,
  badge,
  expanded,
  editing,
  highlight = false,
  onToggle,
  onEdit,
  onSave,
  onCancel,
  errors = [],
  layout,
  extras,
  actions,
  children,
  card,
  createdAt,
  updatedAt,
}: {
  /** Shown under the header whether the record is open or closed. */
  card?: ReactNode;
  row: T;
  index: number;
  /** Names the record's buttons. Taken from the first column when not given. */
  name?: string;
  summaryColumns: SummaryColumn<T>[];
  status?: string;
  statusTone?: ChipTone;
  badge?: ReactNode;
  expanded: boolean;
  editing: boolean;
  highlight?: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  errors?: string[];
  /** The record's fields, in titled groups. Drives both view and edit. */
  layout: RecordGroup[];
  /** Full-width material under the fields in the expanded view. */
  extras?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  createdAt?: string | null;
  updatedAt?: string | null;
}) {
  const bodyId = useId();

  useEscape(editing, onCancel);
  const groups = withRecordDates(layout, formatTimestamp(createdAt), formatTimestamp(updatedAt));
  const recordName = (name || textOf(summaryColumns[0]?.render(row))).trim() || `Record ${index + 1}`;

  // After Save or Cancel the keyboard goes back to this record's pencil.
  const pencil = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current && !editing) pencil.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  return (
    <article
      data-record-id={row.id}
      className={`overflow-hidden rounded-2xl border bg-white transition-shadow ${
        highlight ? "border-butter-dark ring-2 ring-butter-dark/40" : "border-ink/10"
      }`}
    >
      <div
        className={`${ROW.frame} ${badge !== undefined || status !== undefined ? ROW.wrap : ""} py-2 hover:bg-ink/[0.02]`}
      >
        <button
          type="button"
          aria-label={`${expanded ? "Collapse" : "Expand"} record: ${recordName}`}
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={onToggle}
          className={`${ROW.main} rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-butter-dark`}
        >
          <ChevronIcon open={expanded} />
          <span className={`${ROW.first} truncate text-xs font-semibold text-ink`}>
            {summaryColumns[0] ? shown(summaryColumns[0].render(row)) : `Record ${index + 1}`}
          </span>
          {/* The remaining key columns, dropped one group at a time as the
              screen narrows: at phone width only the name is left, and every
              field is still readable in the expanded record below. */}
          {summaryColumns.slice(1, MAX_COLUMNS).map((column, position) => (
            <span
              key={column.key}
              className={`${ROW.column(position)} truncate text-[11px] text-ink-soft/60 ${
                column.align === "right" ? ROW.right : ""
              }`}
            >
              {shown(column.render(row))}
            </span>
          ))}
        </button>
        {/* Fixed-width slots: chips differ in length, and without these the
            columns before them would start at a different place on every row. */}
        {badge !== undefined && <span className={ROW.badge}>{badge}</span>}
        {status !== undefined && (
          <span className={ROW.status} title={status || undefined}>
            {status ? <StatusChip status={status} tone={statusTone} compact /> : <span className="text-[11px] text-ink-soft/60">-</span>}
          </span>
        )}
        <button
          ref={pencil}
          type="button"
          aria-label={`Edit record: ${recordName}`}
          onClick={onEdit}
          className={`${ROW.pencil} rounded-lg py-1.5 text-ink-soft/50 outline-none hover:bg-ink/5 hover:text-ink focus-visible:ring-2 focus-visible:ring-butter-dark`}
        >
          <PencilIcon />
        </button>
      </div>
      {card}
      {/* Always present, so the toggle's aria-controls has something to point at. */}
      <div id={bodyId} hidden={!expanded}>
      {expanded && (
        <div className="border-t border-ink/5 px-5 py-4">
          {editing ? (
            <div className="flex flex-col gap-3">
              {errors.length > 0 && (
                <ul className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {errors.map((error) => (
                    <li key={error}>• {error}</li>
                  ))}
                </ul>
              )}
              <EditFieldGrid groups={groups} />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded-full border border-ink/10 px-4 py-1.5 text-xs font-semibold text-ink-soft/70 hover:bg-ink/5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onSave}
                  className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <ReadOnlyFieldGrid groups={groups} />
              {extras}
              {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
          )}
          {children}
        </div>
      )}
      </div>
    </article>
  );
}

