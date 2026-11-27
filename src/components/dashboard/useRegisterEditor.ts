import { useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";

/** The one record a register currently has open for editing. Held above the
 *  section so an unsaved edit survives a move between modal steps. */
export interface RecordEditState<T> {
  id: string;
  draft: T;
  isNew: boolean;
}

/** What the modal needs to resolve an open edit when the user tries to close
 *  it: save returns false when the record still has validation errors. */
export interface RegisterEditHandle {
  save: () => boolean;
  discard: () => void;
}

/**
 * Expand/collapse and per-record edit state for one register.
 *
 * Every register behaves the same way, and the rules are worth stating once
 * rather than in eight sections:
 *
 *  - Exactly one record per register may be in edit mode. "+ Add" is disabled
 *    while one is open, so a half-typed record cannot be abandoned by starting
 *    another.
 *  - Edits are made against a DRAFT COPY. Cancel restores the last saved
 *    values by throwing the draft away; nothing is written until Save passes
 *    validation. A record added and then cancelled is removed again, because
 *    an empty row would otherwise be left reporting nothing.
 *  - Save commits to the modal's working draft only. The modal's Save Draft
 *    and Submit remain the real save and the real submission.
 */
export function useRegisterEditor<T extends { id: string }>({
  edit,
  setEdit,
  editRef,
  validate,
  commit,
  dropRow,
}: {
  edit: RecordEditState<T> | null;
  setEdit: Dispatch<SetStateAction<RecordEditState<T> | null>>;
  editRef?: MutableRefObject<RegisterEditHandle | null>;
  /** Blocking messages for this draft; an empty list means it may save. */
  validate: (draft: T) => string[];
  commit: (id: string, draft: T) => void;
  /** Removes a never-saved record when its first edit is cancelled. */
  dropRow: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  function startEdit(row: T, isNew = false) {
    setEdit({ id: row.id, draft: { ...row }, isNew });
    setExpanded((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));
    setErrors([]);
  }

  function patchDraft(patch: Partial<T>) {
    setEdit((prev) => (prev ? { ...prev, draft: { ...prev.draft, ...patch } } : prev));
  }

  function saveEdit(): boolean {
    if (!edit) return false;
    const issues = validate(edit.draft);
    if (issues.length > 0) {
      setErrors(issues);
      return false;
    }
    commit(edit.id, { ...edit.draft, updatedAt: new Date().toISOString() } as T);
    setExpanded((prev) => prev.filter((id) => id !== edit.id));
    setEdit(null);
    setErrors([]);
    return true;
  }

  function discardEdit() {
    if (edit?.isNew) dropRow(edit.id);
    if (edit) setExpanded((prev) => prev.filter((id) => id !== edit.id));
    setEdit(null);
    setErrors([]);
  }

  // The modal closes over the latest save/discard so its "unsaved record"
  // dialog acts on the record that is actually open, not the one that was
  // open when the section first rendered.
  useEffect(() => {
    if (editRef) editRef.current = { save: saveEdit, discard: discardEdit };
  });

  const toggle = (id: string) =>
    setExpanded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return {
    expanded,
    setExpanded,
    errors,
    startEdit,
    patchDraft,
    saveEdit,
    discardEdit,
    toggle,
    isEditing: (id: string) => edit?.id === id,
    expandAll: (ids: string[]) => setExpanded(ids),
    collapseAll: () => setExpanded([]),
  };
}
