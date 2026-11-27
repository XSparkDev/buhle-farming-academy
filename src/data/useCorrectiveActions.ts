import { useEffect, useState } from "react";
import { getCorrectiveActions } from "./storage";
import type { CorrectiveAction } from "../types";

/** Corrective actions from the database (loaded at sign-in); re-renders when one changes. */
export function useCorrectiveActions(): CorrectiveAction[] {
  const [actions, setActions] = useState(getCorrectiveActions);
  useEffect(() => {
    const handler = () => setActions(getCorrectiveActions());
    handler();
    window.addEventListener("buhle-data-changed", handler);
    return () => window.removeEventListener("buhle-data-changed", handler);
  }, []);
  return actions;
}
