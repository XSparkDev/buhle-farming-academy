import { screen } from "@testing-library/react";

/** The Edit or expand button of the nth record on screen, counting from 1.
 *  The buttons are named after their record, so tests find them by position. */
export function recordButton(kind: "Edit" | "Expand" | "Collapse", position: number): HTMLElement {
  const button = queryRecordButton(kind, position);
  if (!button) throw new Error(`No ${kind} button for record ${position}`);
  return button;
}

export function queryRecordButton(kind: "Edit" | "Expand" | "Collapse", position: number): HTMLElement | null {
  const name = kind === "Edit" ? /^Edit record: / : /^(Expand|Collapse) record: /;
  const button = screen.queryAllByRole("button", { name })[position - 1];
  if (!button) return null;
  return button.getAttribute("aria-label")?.startsWith(`${kind} `) ? button : null;
}
