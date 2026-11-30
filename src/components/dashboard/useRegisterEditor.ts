import { createElement, useContext, useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { RegisterDraftContext } from "./registerDraftStore";

/** The one record a register currently has open for editing. Held above the
 *  section so an unsaved edit survives a move between modal steps. `original`
 *  is the last saved version, so an untouched edit can be closed automatically
 *  when the user asks for another block. */
export interface RecordEditState<T> {
  id: string;
  draft: T;
  original: T;
  isNew: boolean;
}

/** What the modal needs to resolve an open edit when the user tries to close
 *  it: save returns false when the record still has validation errors. */
export interface RegisterEditHandle {
  save: () => boolean;
  discard: () => void;
}

function unchanged<T extends { id: string }>(edit: RecordEditState<T>): boolean {
  const strip = (value: T) => {
    const { updatedAt: _updatedAt, ...rest } = value as Record<string, unknown>;
    return JSON.stringify(rest);
  };
  return !edit.isNew && strip(edit.draft) === strip(edit.original);
}

function revealBlock(id: string) {
  if (typeof document === "undefined") return;
  const blocks = Array.from(document.querySelectorAll<HTMLElement>("[data-record-id]"));
  const node = blocks.find((element) => element.dataset.recordId === id);
  // jsdom has no scrollIntoView; the guard keeps the behaviour testable.
  if (!node || typeof node.scrollIntoView !== "function") return;
  const room = node.closest<HTMLElement>(".overflow-y-auto")?.clientHeight || window.innerHeight;
  // A block that fits is centred. A taller one cannot be, without hiding its
  // first fields, so it starts a little way down the window instead.
  const floating = document.querySelector<HTMLElement>('[data-floating="true"]')?.offsetHeight ?? 0;
  const fits = !floating && node.offsetHeight <= room * 0.8;
  const offset = floating ? floating + 12 : Math.round(room * 0.2);
  node.style.scrollMarginTop = fits ? "" : `${offset}px`;
  node.scrollIntoView({ block: fits ? "center" : "start", behavior: "smooth" });
}

/**
 * Expand/collapse and per-record edit state for one register.
 *
 * Every register behaves the same way:
 *  - Exactly one block per register may be open. Opening another collapses the
 *    first. While one is being edited, no other block can open, "+ Add" is
 *    disabled, and a request for another block names the rule, highlights and
 *    scrolls to the open block. An untouched edit is cancelled automatically.
 *  - Edits are made against a DRAFT COPY. Cancel restores the last saved values
 *    by throwing the draft away; a record added and then cancelled is removed
 *    again. Nothing is written until Save passes validation.
 *  - Save commits to the modal's working draft only. Submit is what
 *    makes it a real submission.
 */
export function useRegisterEditor<T extends { id: string }>({
  edit,
  setEdit,
  editRef,
  draftKey,
  validate,
  commit,
  dropRow,
  tidy,
  onFixed,
}: {
  /** Corrects obvious slips before the draft is checked and saved. */
  tidy?: (draft: T) => { record: T; fixes: string[] };
  /** Told what tidy changed, once the record has saved. */
  onFixed?: (fixes: string[]) => void;
  /** The register's key in the submission's draft store, when it uses one. */
  draftKey?: string;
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
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [newId, setNewId] = useState<string | null>(null);

  // Runs after the new block has rendered, so the form comes into view without
  // the user having to scroll to it.
  useEffect(() => {
    if (newId) revealBlock(newId);
  }, [newId]);

  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  /** Returns true when the request may continue. */
  function guard(requestedId: string): boolean {
    if (!edit || edit.id === requestedId) return true;
    if (unchanged(edit)) {
      setEdit(null);
      setErrors([]);
      return true;
    }
    setBlockedMessage("Save or cancel the open record first.");
    setHighlightId(edit.id);
    revealBlock(edit.id);
    return false;
  }

  function startEdit(row: T, isNew = false) {
    if (!guard(row.id)) return;
    setEdit({ id: row.id, draft: { ...row }, original: { ...row }, isNew });
    if (isNew) setNewId(row.id);
    setExpanded([row.id]);
    setErrors([]);
    setBlockedMessage(null);
  }

  function patchDraft(patch: Partial<T>) {
    setEdit((prev) => (prev ? { ...prev, draft: { ...prev.draft, ...patch } } : prev));
  }

  function saveEdit(): boolean {
    if (!edit) return false;
    const { record, fixes } = tidy ? tidy(edit.draft) : { record: edit.draft, fixes: [] };
    // The form shows any correction even when something else is still missing.
    if (fixes.length > 0) setEdit({ ...edit, draft: record });
    const issues = validate(record);
    if (issues.length > 0) {
      setErrors(issues);
      return false;
    }
    commit(edit.id, { ...record, updatedAt: new Date().toISOString() } as T);
    if (fixes.length > 0) onFixed?.(fixes);
    setExpanded((prev) => prev.filter((id) => id !== edit.id));
    setEdit(null);
    setErrors([]);
    setBlockedMessage(null);
    return true;
  }

  function discardEdit() {
    if (edit?.isNew) dropRow(edit.id);
    if (edit) setExpanded((prev) => prev.filter((id) => id !== edit.id));
    setEdit(null);
    setErrors([]);
    setBlockedMessage(null);
    setHighlightId(null);
  }

  // The modal closes over the latest save/discard so its "unsaved record"
  // dialog acts on the record that is actually open, not the one that was
  // open when the section first rendered.
  const store = useContext(RegisterDraftContext);
  useEffect(() => {
    if (editRef) editRef.current = { save: saveEdit, discard: discardEdit };
    if (draftKey && edit) store?.handles.current.set(draftKey, { save: saveEdit, discard: discardEdit });
  });

  function toggle(id: string) {
    if (!guard(id)) return;
    setExpanded((prev) => {
      if (prev.includes(id)) {
        // An open edit is never collapsed by the chevron; use Cancel.
        return edit?.id === id ? prev : prev.filter((x) => x !== id);
      }
      return [id];
    });
  }

  return {
    expanded,
    setExpanded,
    errors,
    blockedMessage,
    highlightId,
    startEdit,
    patchDraft,
    saveEdit,
    discardEdit,
    toggle,
    isEditing: (id: string) => edit?.id === id,
    expandAll: (ids: string[]) => setExpanded(ids.slice(0, 1)),
    collapseAll: () => setExpanded([]),
  };
}

/** Inline rule note shared by every register header. */
export function RegisterGuardNote({ message }: { message?: string | null }) {
  if (!message) return null;
  return createElement(
    "p",
    {
      role: "status",
      className:
        "rounded-xl border border-butter-dark/40 bg-butter/20 px-3 py-2 text-[11px] font-semibold text-ink",
    },
    message
  );
}
