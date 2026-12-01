import { reportRowsFor, withSubmission } from "../../../data/businessDevelopmentEngine";
import type { Opportunity } from "../../../types/businessDevelopment";

/** How long Undo is offered after a Quick submit. */
export const QUICK_SUBMIT_UNDO_MS = 8000;

type Schedule = NonNullable<Opportunity["reporting"]>;

/**
 * The schedule with a Quick submit taken back. If nothing else has changed, the
 * schedule from before is returned exactly. Otherwise only that report is put
 * back, so later changes to other reports are kept.
 */
export function withoutSubmission(current: Schedule, rowId: string, submittedDate: string, before: Schedule): Schedule {
  if (JSON.stringify(current) === JSON.stringify(withSubmission(before, rowId, submittedDate))) return before;
  const original = reportRowsFor(before).find((row) => row.id === rowId);
  const rows = reportRowsFor(current).map((row) => (row.id === rowId && original ? original : row));
  return {
    ...current,
    rows,
    dueDates: rows.map((row) => row.dueDate),
    submissions: rows
      .filter((row) => Boolean(row.submittedDate))
      .map((row) => ({ dueDate: row.dueDate, submittedDate: row.submittedDate })),
  };
}
