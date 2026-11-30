/**
 * The one step each corrective action can take next, and what its button says.
 * The page and the data store both read this, so a button can never be shown
 * for a step the store will not carry out.
 */
import type { ActionStatus } from "../types";

export interface ActionStep {
  to: ActionStatus;
  /** What the button says. */
  label: string;
  /** What the confirmation says afterwards. */
  done: string;
}

const START: ActionStep = { to: "In Progress", label: "Start", done: "Action started" };
const COMPLETE: ActionStep = { to: "Completed", label: "Mark completed", done: "Action marked completed" };

/** Completed and cancelled actions have no next step. */
export function nextActionStep(status: ActionStatus): ActionStep | null {
  if (status === "Open") return START;
  // Late work is finished in one click.
  if (status === "In Progress" || status === "Overdue") return COMPLETE;
  return null;
}
