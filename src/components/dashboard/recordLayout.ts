/**
 * How one record is laid out. A register describes each record once, as titled
 * groups of fields in a fixed order; the expanded view and the edit form are
 * both drawn from that description, so they cannot drift apart.
 */
import type { ReactNode } from "react";

export interface RecordField {
  label: string;
  /** Shown when the record is expanded. Left out for edit-only controls. */
  view?: ReactNode;
  /** The control shown when editing. Left out for fields that are not typed. */
  edit?: ReactNode;
  /** Takes a whole row. Notes and commentary always do. */
  wide?: boolean;
}

export interface RecordGroup {
  title: string;
  fields: RecordField[];
  testId?: string;
  /** Sets the group apart in a tinted panel, as the proposal fields are. */
  highlight?: boolean;
  /** A full-width note or control under the group's fields, when editing. */
  editExtra?: ReactNode;
  /** The same, when viewing. */
  viewExtra?: ReactNode;
}

/** The last group of every record, which ends with when it was made and changed. */
export const RECORD_GROUP = "Record";

const LONG_TEXT = /^(note|notes|commentary)$/i;
export const isWide = (field: RecordField) => field.wide ?? LONG_TEXT.test(field.label);

export const isEmpty = (value: ReactNode) => value === null || value === undefined || value === "" || value === false;

/** Short fields first, in the order given; whole-row fields after them. */
export const ordered = (fields: RecordField[]) => [...fields.filter((f) => !isWide(f)), ...fields.filter(isWide)];

/** Adds Created and Updated to the Record group, ahead of its long text. */
export function withRecordDates(groups: RecordGroup[], created: ReactNode, updated: ReactNode): RecordGroup[] {
  const dates: RecordField[] = [
    { label: "Created", view: created },
    { label: "Updated", view: updated },
  ];
  const existing = groups.find((group) => group.title === RECORD_GROUP);
  const record: RecordGroup = {
    ...existing,
    title: RECORD_GROUP,
    fields: [...(existing?.fields ?? []), ...dates],
  };
  // Record always comes last.
  return [...groups.filter((group) => group !== existing), record];
}

/** Each label once per card: the first place it appears keeps it. */
export function withoutRepeats(groups: RecordGroup[], has: (field: RecordField) => boolean): RecordGroup[] {
  const seen = new Set<string>();
  return groups.map((group) => ({
    ...group,
    fields: ordered(group.fields.filter(has)).filter((field) => {
      if (seen.has(field.label)) return false;
      seen.add(field.label);
      return true;
    }),
  }));
}
