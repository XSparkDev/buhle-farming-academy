import { createContext, useContext, useEffect, useId, type ReactNode } from "react";
import { StatusChip, type ChipTone } from "./StatusChip";
import { formatTimestamp } from "../../data/format";

/** Labels the expanded view has already printed, so no field appears twice. */
const ShownFieldsContext = createContext<ReadonlySet<string>>(new Set());

export interface SummaryColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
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
  createdAt,
  updatedAt,
}: {
  row: T;
  index: number;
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

  useEffect(() => {
    if (!editing) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editing, onCancel]);

  return (
    <article
      data-record-id={row.id}
      className={`scroll-mt-4 overflow-hidden rounded-2xl border bg-white transition-shadow ${
        highlight ? "border-butter-dark ring-2 ring-butter-dark/40" : "border-ink/10"
      }`}
    >
      <div className="flex items-center gap-2 px-3 py-2 hover:bg-ink/[0.02]">
        <button
          type="button"
          aria-label={`${expanded ? "Collapse" : "Expand"} record ${index + 1}`}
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
          type="button"
          aria-label={`Edit record ${index + 1}`}
          onClick={onEdit}
          className="rounded-lg p-1.5 text-ink-soft/50 outline-none hover:bg-ink/5 hover:text-ink focus-visible:ring-2 focus-visible:ring-butter-dark"
        >
          <PencilIcon />
        </button>
      </div>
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
      {expanded && (
        <div id={bodyId} className="border-t border-ink/5 px-5 py-4">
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
