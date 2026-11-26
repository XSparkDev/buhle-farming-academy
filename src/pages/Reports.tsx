import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useDataStore } from "../data/DataStoreContext";
import { useToast } from "../components/common/ToastContext";
import { formatTarget, formatValue, getStatus, statusLabel } from "../data/kpiEngine";
import { daysUntilDue, getEffectiveStatus, getSubmissionEwsStatus } from "../data/cycleEngine";
import { StatusBadge } from "../components/kpi/StatusBadge";
import { departmentDisplayName } from "../data/masterData";
import { projectTrackerFlag } from "../data/projectTracker";
import type { ActionStatus } from "../types";

const TABS = [
  { key: "weekly", label: "Weekly Management" },
  { key: "monthly", label: "Monthly Executive" },
  { key: "board", label: "Board Pack" },
  { key: "exports", label: "Exports" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const actionStatuses: ActionStatus[] = ["Open", "In Progress", "Completed", "Overdue", "Cancelled"];

function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
}

function download(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card-surface rounded-3xl border border-ink/10 p-6 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-soft/50">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ what }: { what: string }) {
  return <p className="text-sm text-ink-soft/40">No {what} to report yet.</p>;
}

export function Reports() {
  const { kpis, cycles, risks, actions, trackedProjects } = useDataStore();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const requested = params.get("view");
  const active: TabKey = TABS.some((t) => t.key === requested) ? (requested as TabKey) : "weekly";

  const criticalRisks = risks.filter((r) => r.level === "red" && r.status !== "Resolved");
  const emergingRisks = risks.filter((r) => r.level === "amber" && r.status !== "Resolved");
  const overdueCycles = cycles.filter((c) => getEffectiveStatus(c) === "Overdue");
  const openActions = actions.filter((a) => a.status !== "Completed" && a.status !== "Cancelled");
  const completedActions = actions.filter((a) => a.status === "Completed").length;

  const counts = { green: 0, amber: 0, red: 0, no_data: 0, not_available: 0, threshold_unset: 0 };
  kpis.forEach((k) => counts[getStatus(k)]++);
  const reportingTotal = kpis.length - counts.no_data - counts.not_available - counts.threshold_unset;
  const score =
    reportingTotal === 0
      ? 0
      : Math.round(((counts.green * 100 + counts.amber * 55 + counts.red * 10) / (reportingTotal * 100)) * 100);

  function runExport(label: string, filename: string, rows: (string | number)[][]) {
    try {
      download(filename, toCsv(rows));
      toast.success(`${label} exported successfully`);
    } catch {
      toast.error(`Unable to export ${label.toLowerCase()}`);
    }
  }

  function exportKpis() {
    const rows = [["KPI", "Department", "Current", "Target", "Status"]];
    kpis.forEach((k) =>
      rows.push([k.name, departmentDisplayName(k.department), String(k.currentValue), String(k.target), getStatus(k)])
    );
    runExport("KPIs", "buhle-kpi-export.csv", rows);
  }
  function exportRisks() {
    const rows = [["Risk", "Category", "Department", "Level", "Owner", "Status"]];
    risks.forEach((r) =>
      rows.push([r.name, r.category, departmentDisplayName(r.department), r.level, r.owner, r.status])
    );
    runExport("Risks", "buhle-risk-export.csv", rows);
  }
  function exportActions() {
    const rows = [["Action", "Owner", "Due Date", "Status"]];
    actions.forEach((a) => rows.push([a.description, a.owner, a.dueDate, a.status]));
    runExport("Corrective actions", "buhle-actions-export.csv", rows);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Reports</h1>
          <p className="text-sm text-ink-soft/60">Standard reports, built from the current demo data.</p>
        </div>
        <div role="tablist" aria-label="Reports" className="flex flex-wrap gap-1 rounded-full bg-ink/[0.06] p-1">
          {TABS.map((tab) => {
            const selected = tab.key === active;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setParams(tab.key === "weekly" ? {} : { view: tab.key }, { replace: true })}
                className={`rounded-full px-5 py-1.5 text-sm font-semibold transition ${
                  selected ? "bg-ink text-butter" : "text-ink-soft/70 hover:bg-ink/5"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div role="tabpanel">
        {active === "weekly" && (
          <div className="flex flex-col gap-5">
            <Panel title="Submission status per department">
              {cycles.length === 0 ? (
                <Empty what="cycles" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[48rem] text-left text-sm">
                    <thead className="border-b border-ink/10 text-xs uppercase text-ink-soft/40">
                      <tr>
                        <th className="py-2 font-medium">Department</th>
                        <th className="py-2 font-medium">Dataset</th>
                        <th className="py-2 font-medium">Period</th>
                        <th className="py-2 font-medium">Status</th>
                        <th className="py-2 font-medium">Submitted by</th>
                        <th className="py-2 font-medium">Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cycles.map((c) => (
                        <tr key={c.cycleId} className="border-b border-ink/5 last:border-0">
                          <td className="py-2 pr-3 text-ink-soft/80">{departmentDisplayName(c.department)}</td>
                          <td className="py-2 pr-3 text-ink-soft/60">{c.dataset}</td>
                          <td className="py-2 pr-3 text-ink-soft/60">{c.reportingPeriod}</td>
                          <td className="py-2 pr-3 text-ink-soft/60">{getEffectiveStatus(c)}</td>
                          <td className="py-2 pr-3 text-ink-soft/60">{c.submittedBy || "-"}</td>
                          <td className="py-2 text-ink-soft/60">
                            {new Date(c.dueDate).toLocaleDateString("en-ZA")}
                            <span className="ml-1 text-xs text-ink-soft/40">
                              ({Math.abs(daysUntilDue(c))} days)
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Panel title={`Overdue submissions (${overdueCycles.length})`}>
                {overdueCycles.length === 0 ? (
                  <Empty what="overdue submissions" />
                ) : (
                  <ul className="flex flex-col gap-1.5 text-sm text-ink-soft/70">
                    {overdueCycles.map((c) => (
                      <li key={c.cycleId}>
                        • {departmentDisplayName(c.department)}: {c.dataset}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="Submission early warnings">
                {cycles.length === 0 ? (
                  <Empty what="submissions" />
                ) : (
                  <ul className="flex flex-col gap-1.5 text-sm text-ink-soft/70">
                    {cycles.map((c) => (
                      <li key={c.cycleId} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">
                          {departmentDisplayName(c.department)}: {c.reportingPeriod}
                        </span>
                        <StatusBadge status={getSubmissionEwsStatus(c)} compact />
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Panel title={`Critical and emerging risks (${criticalRisks.length + emergingRisks.length})`}>
                {criticalRisks.length + emergingRisks.length === 0 ? (
                  <Empty what="open risks" />
                ) : (
                  <ul className="flex flex-col gap-1.5 text-sm text-ink-soft/70">
                    {[...criticalRisks, ...emergingRisks].map((r) => (
                      <li key={r.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">
                          {r.name} <span className="text-ink-soft/40">({departmentDisplayName(r.department)})</span>
                        </span>
                        <StatusBadge status={r.level} compact />
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title={`Open corrective actions (${openActions.length})`}>
                {openActions.length === 0 ? (
                  <Empty what="open actions" />
                ) : (
                  <ul className="flex flex-col gap-1.5 text-sm text-ink-soft/70">
                    {openActions.map((a) => (
                      <li key={a.id}>
                        • {a.description} <span className="text-ink-soft/40">({a.owner})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </div>
        )}

        {active === "monthly" && (
          <div className="flex flex-col gap-5">
            <Panel title={`KPI performance (${kpis.length} indicators)`}>
              {kpis.length === 0 ? (
                <Empty what="KPIs" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[52rem] text-left text-sm">
                    <thead className="border-b border-ink/10 text-xs uppercase text-ink-soft/40">
                      <tr>
                        <th className="py-2 font-medium">KPI</th>
                        <th className="py-2 font-medium">Department</th>
                        <th className="py-2 font-medium">Current</th>
                        <th className="py-2 font-medium">Target</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kpis.map((k) => (
                        <tr key={k.id} className="border-b border-ink/5 last:border-0">
                          <td className="py-2 pr-3 font-medium text-ink">{k.name}</td>
                          <td className="py-2 pr-3 text-ink-soft/60">{departmentDisplayName(k.department)}</td>
                          <td className="py-2 pr-3 text-ink-soft/70">{formatValue(k)}</td>
                          <td className="py-2 pr-3 text-ink-soft/60">{formatTarget(k)}</td>
                          <td className="py-2 text-ink-soft/60">{statusLabel[getStatus(k)]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Panel title="Risks">
                <p className="text-sm text-ink-soft/70">
                  {risks.length} total · {criticalRisks.length} critical · {emergingRisks.length} emerging
                </p>
              </Panel>
              <Panel title="Actions">
                <p className="text-sm text-ink-soft/70">
                  {actions.length} total · {completedActions} completed · {openActions.length} open
                </p>
              </Panel>
              <Panel title="Submissions">
                <p className="text-sm text-ink-soft/70">
                  {cycles.length} cycles · {overdueCycles.length} overdue
                </p>
              </Panel>
              <Panel title="Farmer Support projects">
                <p className="text-sm text-ink-soft/70">
                  {trackedProjects.length} projects · {trackedProjects.filter((p) => projectTrackerFlag(p)).length} flagged
                </p>
                <p className="mt-1 text-xs text-ink-soft/40">Demo tracker - requirements to be confirmed with the client.</p>
              </Panel>
            </div>
          </div>
        )}

        {active === "board" && (
          <div className="flex flex-col gap-5">
            <p className="text-xs text-ink-soft/50">Prepared from the Executive environment.</p>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Panel title="Organisational health">
                <p className="text-3xl font-bold text-ink">{score} / 100</p>
                <p className="mt-1 text-xs text-ink-soft/50">
                  {counts.green} on target · {counts.amber} emerging · {counts.red} critical
                </p>
              </Panel>
              <Panel title="Action completion">
                <p className="text-3xl font-bold text-ink">
                  {completedActions} / {actions.length}
                </p>
                <p className="mt-1 text-xs text-ink-soft/50">Corrective actions completed</p>
              </Panel>
              <Panel title="Submissions">
                <p className="text-3xl font-bold text-ink">{cycles.length}</p>
                <p className="mt-1 text-xs text-ink-soft/50">
                  {overdueCycles.length} overdue this period
                </p>
              </Panel>
            </div>
            <Panel title="Top risks">
              {criticalRisks.length === 0 ? (
                <Empty what="critical risks" />
              ) : (
                <ul className="flex flex-col gap-2 text-sm text-ink-soft/70">
                  {criticalRisks.slice(0, 5).map((r) => (
                    <li key={r.id}>
                      • {r.name} <span className="text-ink-soft/40">({departmentDisplayName(r.department)})</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Action status breakdown">
              {actions.length === 0 ? (
                <Empty what="actions" />
              ) : (
                <ul className="flex flex-col gap-1 text-sm text-ink-soft/70">
                  {actionStatuses.map((s) => (
                    <li key={s}>
                      {s}: {actions.filter((a) => a.status === s).length}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        )}

        {active === "exports" && (
          <Panel title="CSV data export">
            <div className="flex flex-wrap gap-3">
              <button onClick={exportKpis} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-butter hover:bg-ink-soft">
                Export KPIs
              </button>
              <button onClick={exportRisks} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-butter hover:bg-ink-soft">
                Export Risks
              </button>
              <button onClick={exportActions} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-butter hover:bg-ink-soft">
                Export Corrective Actions
              </button>
            </div>
            <p className="mt-4 text-xs text-ink-soft/40">PDF export is planned for a later phase.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}
