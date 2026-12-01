import { useContext, useEffect, useState, type ReactNode } from "react";
import type { RagStatus } from "../../types";
import { newlyNeedsAttention, summarisePreview } from "../../data/previewSummary";
import { AccordionItem } from "../common/Accordion";
import { newPreviewSession, PreviewSessionContext, readPreviewChoice, storePreviewChoice } from "./previewSession";

export interface PreviewRow {
  /** Unique within the section: the KPI, plus a label where it repeats. */
  id: string;
  status: RagStatus;
  content: ReactNode;
}

/**
 * The collapsible Early Warning preview every submission section shows.
 *
 * It starts closed, with a one-line count in its header. It opens by itself only
 * when a KPI changes to critical or emerging while the user is editing, and
 * otherwise stays as the user left it.
 */
export function EarlyWarningPanel({ rows }: { rows: PreviewRow[] }) {
  const shared = useContext(PreviewSessionContext);
  const [own] = useState(newPreviewSession);
  const session = shared ?? own;
  const section = rows.map((row) => row.id).join("|");

  const [state, setState] = useState(() => ({
    section,
    expanded: session.opened.has(section) || (readPreviewChoice(section) ?? false),
  }));
  // A different section can reuse this instance; it brings its own state.
  const expanded =
    state.section === section ? state.expanded : session.opened.has(section) || (readPreviewChoice(section) ?? false);

  const statuses = rows.map((row) => `${row.id}=${row.status}`).join("|");
  useEffect(() => {
    const changed = newlyNeedsAttention(session.seen, rows);
    rows.forEach((row) => session.seen.set(row.id, row.status));
    if (changed) {
      session.opened.add(section);
      setState({ section, expanded: true });
    }
    // Runs when a status changes, not on every render of the rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statuses, section, session]);

  function toggle() {
    session.opened.delete(section);
    storePreviewChoice(section, !expanded);
    setState({ section, expanded: !expanded });
  }

  return (
    <AccordionItem
      tone="dark"
      keepMounted
      title="Early Warning preview"
      summary={summarisePreview(rows.map((row) => row.status))}
      detail={<div className="flex flex-col gap-3">{rows.map((row) => <div key={row.id}>{row.content}</div>)}</div>}
      expanded={expanded}
      onToggle={toggle}
    />
  );
}
