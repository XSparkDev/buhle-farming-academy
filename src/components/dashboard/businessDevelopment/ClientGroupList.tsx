import { useId, useState } from "react";
import { groupProjectsByClient, projectPercent } from "../../../data/businessDevelopmentEngine";
import type { BdReport } from "../../../types/businessDevelopment";
import { Fieldset } from "../RegisterFields";
import { StatusChip } from "../StatusChip";
import { ClientHistoryList } from "./ClientHistory";

const rand = (value: number | null) =>
  value === null ? "-" : `R ${Math.round(value).toLocaleString("en-ZA").replace(/,/g, " ")}`;

/** Clients, each opening to its projects. One client is open at a time. */
export function ClientGroupList({ report, onJump }: { report: BdReport; onJump: (projectId: string) => void }) {
  const [openClient, setOpenClient] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const idBase = useId();
  const groups = groupProjectsByClient(report.opportunities.opportunities);

  return (
    <Fieldset title="Clients" description="Open a client to see its projects. A client with several projects appears once.">
      {groups.length === 0 ? (
        <p className="text-xs text-ink-soft/50">No clients to list.</p>
      ) : (
        <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
          {groups.map((group, index) => {
            const open = openClient === group.client;
            const history = historyFor === group.client;
            const bodyId = `${idBase}-${index}`;
            return (
              <li key={group.client} className="rounded-xl border border-ink/10 bg-white">
                <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={bodyId}
                    onClick={() => setOpenClient(open ? null : group.client)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
                  >
                    <span aria-hidden="true" className="text-ink-soft/50">{open ? "▾" : "▸"}</span>
                    <span className="truncate text-xs font-semibold text-ink">{group.client}</span>
                    <span className="shrink-0 text-[11px] text-ink-soft/50">
                      {group.projects.length} project{group.projects.length === 1 ? "" : "s"}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-expanded={history}
                    aria-label={`${history ? "Hide history" : "Client history"} for ${group.client}`}
                    onClick={() => setHistoryFor(history ? null : group.client)}
                    className="rounded-full border border-ink/15 px-2 py-0.5 text-[11px] font-semibold text-ink hover:bg-ink/5"
                  >
                    {history ? "Hide history" : "Client history"}
                  </button>
                </div>
                <div id={bodyId} hidden={!open}>
                  {open && (
                    <ul aria-label={`Projects for ${group.client}`} className="divide-y divide-ink/5 border-t border-ink/5">
                      {group.projects.map((project) => (
                        <li key={project.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                          <span className="min-w-0 flex-1 basis-40 truncate text-xs text-ink">{project.opportunityName || "Untitled project"}</span>
                          <StatusChip status={project.stage} compact />
                          <span className="text-[11px] text-ink-soft/70">{rand(project.estimatedValue)}</span>
                          <span className="text-[11px] text-ink-soft/70">{projectPercent(project)}% complete</span>
                          <button
                            type="button"
                            aria-label={`Go to project ${project.opportunityName || "Untitled project"}`}
                            onClick={() => onJump(project.id)}
                            className="text-[11px] font-semibold text-ink underline decoration-ink/30"
                          >
                            Go to project
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {history && (
                  <div className="border-t border-ink/10 px-3 py-2">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Client history - {group.client}</p>
                    <ClientHistoryList report={report} client={group.client} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Fieldset>
  );
}
