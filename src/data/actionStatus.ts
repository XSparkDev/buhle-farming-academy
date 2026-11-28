import type { CorrectiveAction } from "../types";
import { daysUntil, todayIso } from "./dates";

export const DUE_SOON_DAYS = 14;

const isDone = (a: CorrectiveAction) => a.status === "Completed" || a.status === "Cancelled";

/** The status to show: an unfinished action whose due date has passed is Overdue,
 * whatever was last saved. Saving still moves it on (Overdue -> Completed). */
export function withEffectiveStatus(a: CorrectiveAction, today = todayIso()): CorrectiveAction {
  if (isDone(a) || a.status === "Overdue") return a;
  return daysUntil(a.dueDate, today) < 0 ? { ...a, status: "Overdue" } : a;
}

export function isOverdue(a: CorrectiveAction, today = todayIso()): boolean {
  return withEffectiveStatus(a, today).status === "Overdue";
}

/** Unfinished, not yet overdue, and due within DUE_SOON_DAYS (today included). */
export function isDueSoon(a: CorrectiveAction, today = todayIso()): boolean {
  if (isDone(a) || isOverdue(a, today)) return false;
  const d = daysUntil(a.dueDate, today);
  return d >= 0 && d <= DUE_SOON_DAYS;
}
