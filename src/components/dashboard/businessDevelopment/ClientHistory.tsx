import { useId, useState } from "react";
import { formatTimestamp } from "../../../data/format";
import { buildClientHistory, type ClientHistoryKind } from "../../../data/businessDevelopmentEngine";
import type { BdReport } from "../../../types/businessDevelopment";

/** Dot colour per event type. The type is also printed next to the dot, so the
 *  colour is never the only thing carrying the meaning. */
const KIND_DOTS: Record<ClientHistoryKind, string> = {
  lead: "bg-sky-500",
  proposal: "bg-indigo-500",
  project: "bg-emerald-500",
  contact: "bg-ink/40",
  alert: "bg-rose-500",
};

const KIND_LABELS: Record<ClientHistoryKind, string> = {
  lead: "Lead",
  proposal: "Proposal",
  project: "Project",
  contact: "Contact",
  alert: "Overdue",
};

const LEGEND: ClientHistoryKind[] = ["lead", "proposal", "project", "contact", "alert"];

export function ClientHistoryLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {LEGEND.map((kind) => (
        <li key={kind} className="flex items-center gap-1.5 text-[10px] text-ink-soft/50">
          <span className={`h-1.5 w-1.5 rounded-full ${KIND_DOTS[kind]}`} aria-hidden="true" />
          {KIND_LABELS[kind]}
        </li>
      ))}
    </ul>
  );
}

/** The merged timeline for one client, newest first. Read-only: every line is
 *  derived from the registers, so nothing here can be typed over. */
export function ClientHistoryList({ report, client }: { report: BdReport; client: string }) {
  const events = buildClientHistory(report, client);
  if (events.length === 0) {
    return <p className="text-[11px] text-ink-soft/50">Nothing recorded for this client yet.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <ClientHistoryLegend />
      <ol className="flex flex-col gap-1.5">
        {events.map((event, index) => (
          <li key={`${event.at}-${index}`} className="flex items-start gap-2">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${KIND_DOTS[event.kind]}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] text-ink-soft/80">
                <span className="font-semibold text-ink-soft/60">{KIND_LABELS[event.kind]}</span> · {event.label}
              </p>
              <p className="text-[10px] text-ink-soft/40">
                {formatTimestamp(event.at)}
                {event.record ? ` · ${event.record}` : ""}
                {event.by ? ` · ${event.by}` : ""}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-[10px] text-ink-soft/40">
        Built from the lead, proposal, project and new business registers in this submission.
      </p>
    </div>
  );
}

/** Collapsible "Client history" panel shown inside a lead, proposal or
 *  project record. Collapsed by default: a record is read first, its history
 *  second. */
export function ClientHistoryPanel({
  report,
  client,
  defaultOpen = false,
}: {
  report: BdReport;
  client: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  if (!client.trim()) return null;
  return (
    <div className="mt-3 rounded-xl border border-ink/10 bg-ink/[0.02] px-3 py-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
      >
        <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Client history</span>
        <span className="text-[11px] text-ink-soft/40">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div id={bodyId} className="mt-2">
          <ClientHistoryList report={report} client={client} />
        </div>
      )}
    </div>
  );
}
