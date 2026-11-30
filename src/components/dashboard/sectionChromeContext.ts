import { createContext, type ReactNode } from "react";

/** The source tag and Not Applicable switch of a section that uses a shared
 *  shell, handed to the panel so they sit below it. */
export const SectionControlsContext = createContext<ReactNode>(null);

/** Whether the Early Warning preview is pinned. Held by the submission so it
 *  stays on when the user moves between sections. */
export const PreviewPinContext = createContext<{ pinned: boolean; setPinned: (pinned: boolean) => void } | null>(null);
