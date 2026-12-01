import { createContext } from "react";
import type { RagStatus } from "../../types";

/** What the Early Warning previews remember while one submission window is in use. */
export interface PreviewSession {
  /** The status each KPI row last had, to tell a change from a first look. */
  seen: Map<string, RagStatus>;
  /** Sections opened by a change, until the user opens or closes them. */
  opened: Set<string>;
}

export const newPreviewSession = (): PreviewSession => ({ seen: new Map(), opened: new Set() });

export const PreviewSessionContext = createContext<PreviewSession | null>(null);

const STORAGE_KEY = "buhle.earlyWarningOpen";

/** The user's own choice per section, kept for the browser session. */
export function readPreviewChoice(section: string): boolean | undefined {
  try {
    return (JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, boolean>)[section];
  } catch {
    return undefined;
  }
}

export function storePreviewChoice(section: string, open: boolean): void {
  try {
    const all = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, boolean>;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...all, [section]: open }));
  } catch {
    // Without storage the choice lasts until the section is left.
  }
}
