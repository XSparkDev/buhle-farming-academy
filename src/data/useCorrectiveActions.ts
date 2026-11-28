import { useEffect, useState } from "react";
import { getCorrectiveActions } from "./storage";
import { withEffectiveStatus } from "./actionStatus";
import type { CorrectiveAction } from "../types";

/** Corrective actions from the database (loaded at sign-in); re-renders when one changes.
 * Status is the effective one: anything unfinished past its due date shows as Overdue. */
export function useCorrectiveActions(): CorrectiveAction[] {
  const load = () => getCorrectiveActions().map((a) => withEffectiveStatus(a));
  const [actions, setActions] = useState(load);
  useEffect(() => {
    const handler = () => setActions(load());
    handler();
    window.addEventListener("buhle-data-changed", handler);
    return () => window.removeEventListener("buhle-data-changed", handler);
  }, []);
  return actions;
}
