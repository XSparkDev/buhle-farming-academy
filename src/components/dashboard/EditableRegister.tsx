import type { ReactNode } from "react";
import { ConfirmRemoveButton } from "./ConfirmDialog";
import { RecordBlock, RecordHeaderRow, type SummaryColumn } from "./RecordBlock";
import { rowColumns } from "./recordRow";
import type { RecordGroup } from "./recordLayout";
import { RegisterFilterBar } from "./RegisterFilterBar";
import { RegisterGuardNote, useRegisterEditor } from "./useRegisterEditor";
import { useRegisterDraft } from "./registerDraftStore";
import { useRegisterFilter } from "./useRegisterFilter";

/**
 * The shared block register used by every repeating Finance list.
 *
 * Same rules as BD and Marketing: one block open at a time, nothing else can be
 * opened while a changed draft is in edit mode, edits are committed only on
 * Save, Cancel throws the draft away, Remove always asks first, and filtering is
 * display-only. All record-specific fields are supplied by the section, so the
 * validation and the derived figures stay where they already live.
 */
export function EditableRegister<T extends { id: string; createdAt?: string; updatedAt?: string }>({
  title,
  description,
  addLabel,
  rows,
  onChange,
  blank,
  columns,
  nameFor,
  validate,
  layout,
  derived,
  searchKeys,
  searchLabel = "Search records",
  statusKey,
  statuses = [],
  ownerKey,
  owners = [],
  dateKey,
  extraFields = [],
  embedded = false,
  emptyText = "No records yet. Adjust the filters or add one.",
}: {
  /** True when a titled Fieldset already surrounds the register. */
  embedded?: boolean;
  emptyText?: string;
  title: string;
  description?: string;
  addLabel: string;
  rows: T[];
  onChange: (rows: T[]) => void;
  blank: () => T;
  columns: SummaryColumn<T>[];
  nameFor: (row: T) => string;
  validate: (draft: T, others: T[]) => string[];
  /** One record's fields in titled groups, for viewing and for editing. */
  layout: (record: T, patch: (patch: Partial<T>) => void) => RecordGroup[];
  derived?: (row: T) => ReactNode;
  searchKeys: string[];
  searchLabel?: string;
  statusKey?: string;
  statuses?: readonly string[];
  ownerKey?: string;
  owners?: readonly string[];
  dateKey?: string;
  extraFields?: readonly { key: string; label: string; options: readonly string[] }[];
}) {
  const [edit, setEdit] = useRegisterDraft<T>(title);
  const filter = useRegisterFilter(rows, {
    searchKeys,
    statusKey,
    ownerKey,
    dateKey,
    fields: extraFields,
  });
  const editor = useRegisterEditor<T>({
    edit,
    setEdit,
    draftKey: title,
    validate: (draft) => validate(draft, rows.filter((row) => row.id !== draft.id)),
    commit: (id, draft) => onChange(rows.map((row) => (row.id === id ? draft : row))),
    dropRow: (id) => onChange(rows.filter((row) => row.id !== id)),
  });

  const shownColumns = rowColumns(columns, statusKey);

  return (
    <div className={embedded ? "" : "rounded-2xl border border-ink/10 bg-white/50 p-5 sm:p-6"}>
      <div className={`mb-3 flex flex-wrap items-start gap-3 ${embedded ? "justify-end" : "justify-between"}`}>
        <div className={embedded ? "sr-only" : ""}>
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">{title}</span>
          {description && <p className="mt-1 text-[11px] text-ink-soft/40">{description}</p>}
        </div>
        <button
          type="button"
          disabled={Boolean(edit)}
          onClick={() => {
            const row = blank();
            // Newest first, beside the button. Clearing filters keeps the blank record visible.
            filter.clear();
            onChange([row, ...rows]);
            editor.startEdit(row, true);
          }}
          className="shrink-0 rounded-full border border-ink/15 px-3 py-1 text-xs font-semibold text-ink hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          + {addLabel}
        </button>
      </div>
      {edit && <p className="mb-2 text-right text-[11px] text-ink-soft/50">Save or cancel the open record first.</p>}
      <RegisterGuardNote message={editor.blockedMessage} />
      <RegisterFilterBar
        filter={filter.filter}
        setFilter={filter.setFilter}
        onClear={filter.clear}
        showing={filter.filtered.length}
        total={rows.length}
        statuses={statuses}
        owners={owners}
        fields={extraFields}
        searchLabel={searchLabel}
        showDates={Boolean(dateKey)}
      />
      <div className="mt-3 flex flex-col gap-2">
        {filter.filtered.length > 0 && (
          <RecordHeaderRow
            columns={shownColumns}
            statusLabel={statusKey ? columns.find((c) => c.key === statusKey)?.label ?? "Status" : undefined}
          />
        )}
        {filter.filtered.length === 0 ? (
          <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
            {rows.length === 0 ? emptyText : "No records match these filters."}
          </p>
        ) : (
          filter.filtered.map((row, index) => {
            const isEditing = editor.isEditing(row.id);
            const source = isEditing && edit ? edit.draft : row;
            const status = statusKey ? String((row as Record<string, unknown>)[statusKey] ?? "") : undefined;
            return (
              <RecordBlock<T>
                key={row.id}
                row={source}
                index={index}
                name={nameFor(source)}
                summaryColumns={shownColumns}
                status={status}
                highlight={editor.highlightId === row.id}
                expanded={editor.expanded.includes(row.id) || isEditing}
                editing={isEditing}
                errors={isEditing ? editor.errors : []}
                onToggle={() => editor.toggle(row.id)}
                onEdit={() => (isEditing ? editor.discardEdit() : editor.startEdit(row))}
                onSave={editor.saveEdit}
                onCancel={editor.discardEdit}
                createdAt={row.createdAt}
                updatedAt={row.updatedAt}
                layout={layout(source, editor.patchDraft)}
                actions={
                  <ConfirmRemoveButton
                    label="Remove"
                    name={nameFor(row)}
                    onConfirm={() => onChange(rows.filter((item) => item.id !== row.id))}
                  />
                }
              >
                {derived?.(source)}
              </RecordBlock>
            );
          })
        )}
      </div>
    </div>
  );
}
