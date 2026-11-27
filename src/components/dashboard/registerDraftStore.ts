import { createContext, useContext, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { RecordEditState, RegisterEditHandle } from "./useRegisterEditor";

/** Open record edits for a whole submission, keyed by register. */
export interface RegisterDraftStore {
  drafts: Record<string, unknown>;
  setDrafts: Dispatch<SetStateAction<Record<string, unknown>>>;
  /** Each register's latest save and discard, kept after its section unmounts
   *  so a record left open on another step can still be saved on close. */
  handles: RefObject<Map<string, RegisterEditHandle>>;
}

export const RegisterDraftContext = createContext<RegisterDraftStore | null>(null);

/**
 * One register's open edit. Inside a submission it is held above the sections,
 * so moving to another step never throws an unsaved record away.
 */
export function useRegisterDraft<T>(key: string) {
  const store = useContext(RegisterDraftContext);
  const [local, setLocal] = useState<RecordEditState<T> | null>(null);

  const edit = store ? ((store.drafts[key] as RecordEditState<T> | undefined) ?? null) : local;
  const setEdit: Dispatch<SetStateAction<RecordEditState<T> | null>> = (next) => {
    if (!store) {
      setLocal(next);
      return;
    }
    store.setDrafts((previous) => {
      const current = (previous[key] as RecordEditState<T> | undefined) ?? null;
      const value = typeof next === "function" ? next(current) : next;
      const rest = { ...previous };
      if (value) rest[key] = value;
      else delete rest[key];
      return rest;
    });
  };
  return [edit, setEdit] as const;
}
