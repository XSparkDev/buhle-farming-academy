import { createContext, isValidElement, useContext, useEffect, useId, useRef, type ReactNode } from "react";
import { PencilIcon } from "./PencilIcon";
import { StatusChip, type ChipTone } from "./StatusChip";
import { useEscape } from "../common/useEscape";
import { formatTimestamp } from "../../data/format";

/** Labels the expanded view has already printed, so no field appears twice. */
const ShownFieldsContext = createContext<ReadonlySet<string>>(new Set());

export interface SummaryColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
}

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
  editFields,
  readOnly,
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
  editFields: ReactNode;
  readOnly: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  createdAt?: string | null;
  updatedAt?: string | null;
}) {
  const bodyId = useId();

  useEscape(editing, onCancel);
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
      <div className="flex items-center gap-2 px-3 py-2 hover:bg-ink/[0.02]">
        <button
          type="button"
          aria-label={`${expanded ? "Collapse" : "Expand"} record: ${recordName}`}
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
        >
          <ChevronIcon open={expanded} />
          <span className="min-w-0 flex-[1.4] truncate text-xs font-semibold text-ink">
            {summaryColumns[0] ? summaryColumns[0].render(row) : `Record ${index + 1}`}
          </span>
          {/* The remaining key columns, dropped one group at a time as the
              screen narrows: at phone width only the name is left, and every
              field is still readable in the expanded record below. */}
          {summaryColumns.slice(1, 6).map((column, position) => (
            <span
              key={column.key}
              className={`min-w-0 flex-1 truncate text-[11px] text-ink-soft/60 ${
                position < 2 ? "hidden sm:block" : "hidden lg:block"
              }`}
            >
              {column.render(row) || "-"}
            </span>
          ))}
        </button>
        {/* Fixed-width slots: chips differ in length, and without these the
            columns before them would start at a different place on every row. */}
        {badge !== undefined && <span className="flex w-24 shrink-0 justify-start overflow-hidden">{badge}</span>}
        {status !== undefined && (
          <span className="flex w-28 shrink-0 justify-start overflow-hidden sm:w-40" title={status || undefined}>
            {status && <StatusChip status={status} tone={statusTone} compact />}
          </span>
        )}
        <button
          ref={pencil}
          type="button"
          aria-label={`Edit record: ${recordName}`}
          onClick={onEdit}
          className="rounded-lg p-1.5 text-ink-soft/50 outline-none hover:bg-ink/5 hover:text-ink focus-visible:ring-2 focus-visible:ring-butter-dark"
        >
          <PencilIcon />
        </button>
      </div>
      {card}
      {expanded && !editing && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-ink/5 px-5 py-4 sm:grid-cols-3 lg:grid-cols-4">
          {summaryColumns.filter((column) => column.key !== "createdAt").map((column) => (
            <div key={column.key} className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-ink-soft/40">{column.label}</div>
              <div className="truncate text-xs text-ink-soft/80">{column.render(row) || "-"}</div>
            </div>
          ))}
          <div>
            <div className="text-[10px] uppercase tracking-wide text-ink-soft/40">Created</div>
            <div className="text-xs text-ink-soft/60">{formatTimestamp(createdAt)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-ink-soft/40">Updated</div>
            <div className="text-xs text-ink-soft/60">{formatTimestamp(updatedAt)}</div>
          </div>
        </div>
      )}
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
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">{editFields}</div>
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
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                <ShownFieldsContext.Provider
                  value={new Set([...summaryColumns.map((column) => column.label), ...(status ? ["Status"] : []), "Created", "Updated"])}
                >
                  {readOnly}
                </ShownFieldsContext.Provider>
              </div>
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

export function ReadOnlyField({ label, value }: { label: string; value: ReactNode }) {
  if (useContext(ShownFieldsContext).has(label)) return null;
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-wide text-ink-soft/40">{label}</div>
      <div className="text-xs text-ink-soft/80">{value || "-"}</div>
    </div>
  );
}
