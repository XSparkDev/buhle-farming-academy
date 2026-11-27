import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AccordionGroup } from "../common/Accordion";
import { MiniBarTrend } from "../kpi/MiniBarTrend";
import { useDataStore } from "../../data/DataStoreContext";
import { formatTarget, formatValue } from "../../data/kpiEngine";
import type { Kpi, RagStatus } from "../../types";
import { SectionPanelContext } from "./panelContext";

export interface PanelItem {
  kpi: Kpi | undefined;
  value: number | null;
  emptyNote: string;
  label?: string;
}

/**
 * The panel at the top of every submission section: what the working draft says
 * about this section's KPIs, one view open at a time.
 *
 * Draft values and verdicts come from the same preview rules submission uses;
 * history, risks and corrective actions come from the store. Nothing here is
 * editable, and nothing here is calculated a second way.
 */
export function SectionPanel({
  figures,
  items = [],
  previewStatus,
  preview,
}: {
  /** The section's derived readouts. */
  figures?: ReactNode;
  items?: PanelItem[];
  previewStatus?: (kpi: Kpi | undefined, value: number | null) => { status: RagStatus | string };
  /** The department's existing Early Warning preview. */
  preview?: (items: PanelItem[]) => ReactNode;
}) {
  const { risks, actions } = useDataStore();

  const rows = items.flatMap((item) => {
    if (!item.kpi) return [];
    const status = item.value === null ? "no_data" : String(previewStatus?.(item.kpi, item.value).status ?? "no_data");
    return [{ ...item, kpi: item.kpi, status }];
  });
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  const critical = count("red");
  const emerging = count("amber");
  const onTarget = count("green");
  const reporting = rows.filter((row) => row.value !== null).length;
  const noThreshold = count("threshold_unset");
  const scored = critical + emerging + onTarget;
  const score = scored === 0 ? null : Math.round((onTarget * 100 + emerging * 55 + critical * 10) / scored);

  const kpiIds = new Set(rows.map((row) => row.kpi.id));
  const sectionRisks = risks.filter((risk) => kpiIds.has(risk.kpiId));
  const openRisks = sectionRisks.filter((risk) => risk.status !== "Resolved");
  const riskIds = new Set(sectionRisks.map((risk) => risk.id));
  const sectionActions = actions.filter((action) => riskIds.has(action.riskId));
  const completed = sectionActions.filter((action) => action.status === "Completed").length;
  const overdue = sectionActions.filter((action) => action.status === "Overdue").length;
  const criticalRisks = openRisks.filter((risk) => risk.level === "red").length;
  const emergingRisks = openRisks.filter((risk) => risk.level === "amber").length;

  const show = (kpi: Kpi, value: number) => formatValue({ ...kpi, currentValue: value });
  const noKpis = <p className="text-xs text-ink-soft/50">This section does not feed a KPI.</p>;

  return (
    <div data-testid="section-panel">
      <AccordionGroup
        defaultOpen="figures"
        items={[
          {
            id: "figures",
            title: "Section figures",
            summary: "Calculated from this working draft",
            detail: figures ? (
              <SectionPanelContext.Provider value={true}>
                <div className="flex flex-col gap-3">{figures}</div>
              </SectionPanelContext.Provider>
            ) : (
              <p className="text-xs text-ink-soft/50">No derived figures for this section.</p>
            ),
          },
          {
            id: "kpi-status",
            title: "KPI status",
            summary: `${critical} critical · ${emerging} emerging · ${onTarget} on target`,
            detail:
              rows.length === 0 ? (
                noKpis
              ) : (
                <div className="flex flex-col gap-3">
                  <Facts
                    facts={[
                      ["Critical", critical],
                      ["Emerging", emerging],
                      ["On target", onTarget],
                      ["No data", count("no_data")],
                    ]}
                  />
                  <p className="text-xs font-semibold text-ink">
                    {reporting}/{rows.length} KPIs reporting
                  </p>
                  <Facts
                    facts={[
                      ["Reporting", reporting],
                      ["Not submitted", rows.length - reporting],
                      ["No threshold", noThreshold],
                      ["Active risks", openRisks.length],
                    ]}
                  />
                </div>
              ),
          },
          {
            id: "health",
            title: "Department Health",
            summary: score === null ? "No KPI carries a verdict yet" : `${score}/100`,
            detail: (
              <div className="flex flex-col gap-3">
                <Facts
                  facts={[
                    ["Score", score === null ? "-" : `${score}/100`],
                    ["Scored KPIs", scored],
                    ["On target", onTarget],
                    ["Emerging", emerging],
                    ["Critical", critical],
                  ]}
                />
                <p className="text-[11px] text-ink-soft/50">
                  Weighted 100 / 55 / 10 over KPIs that carry a verdict. Scored for this section only.
                </p>
              </div>
            ),
          },
          {
            id: "headline",
            title: "Headline KPI",
            summary: rows[0]
              ? `${rows[0].label ?? rows[0].kpi.name}: ${rows[0].value === null ? "-" : show(rows[0].kpi, rows[0].value)}`
              : "No KPI",
            detail:
              rows.length === 0 ? (
                noKpis
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {rows.map((row) => (
                    <KpiHistoryCard key={row.kpi.id} name={row.label ?? row.kpi.name} kpi={row.kpi} value={row.value} />
                  ))}
                </div>
              ),
          },
          {
            id: "risk-pulse",
            title: "Risk Pulse",
            summary: `${criticalRisks} critical · ${emergingRisks} emerging risks`,
            detail: (
              <ul className="flex flex-col gap-2 text-xs text-ink-soft/70">
                <li>
                  <strong className="text-ink">Critical: {criticalRisks}</strong> - open risks past the red limit.
                </li>
                <li>
                  <strong className="text-ink">Emerging: {emergingRisks}</strong> - open risks past the amber limit.
                </li>
                <li>
                  <strong className="text-ink">On target: {onTarget}</strong> - KPIs this draft keeps within limits.
                </li>
              </ul>
            ),
          },
          {
            id: "actions",
            title: "Corrective Actions",
            summary: `${completed} / ${sectionActions.length} completed`,
            detail: (
              <div className="flex flex-col gap-3">
                <Facts
                  facts={[
                    ["Completed", completed],
                    ["Overdue", overdue],
                    ["Total", sectionActions.length],
                  ]}
                />
                <p className="text-xs text-ink-soft/70">
                  {completed} / {sectionActions.length} completed
                </p>
                <Link to="/actions" className="text-xs font-semibold text-ink hover:underline">
                  Open Corrective Actions →
                </Link>
              </div>
            ),
          },
          {
            id: "early-warning",
            title: "Early Warning preview",
            summary:
              rows.length === 0
                ? "Nothing to preview"
                : `${critical + emerging} of ${rows.length} figures would raise a warning`,
            detail: preview && rows.length > 0 ? preview(items) : noKpis,
          },
        ]}
      />
    </div>
  );
}

function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {facts.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-ink/5 bg-white px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-ink-soft/50">{label}</dt>
          <dd className="mt-1 text-sm font-semibold text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function KpiHistoryCard({ name, kpi, value }: { name: string; kpi: Kpi; value: number | null }) {
  const show = (figure: number) => formatValue({ ...kpi, currentValue: figure });
  const history = kpi.history;
  const latest = history.at(-1)?.value;
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-4">
      <p className="text-xs font-semibold text-ink">{name}</p>
      <Facts
        facts={[
          ["This draft", value === null ? "-" : show(value)],
          ["Previous", kpi.dataAvailable === false ? "-" : show(kpi.currentValue)],
          ["Target", formatTarget(kpi)],
        ]}
      />
      {history.length === 0 ? (
        <p className="text-[11px] text-ink-soft/50">No reporting history yet.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ink/10 text-ink-soft/50">
                <tr>
                  <th className="px-4 py-2 font-medium">Period</th>
                  <th className="px-4 py-2 font-medium">Value</th>
                  <th className="px-4 py-2 font-medium">Change vs latest</th>
                </tr>
              </thead>
              <tbody>
                {history.map((point, index) => {
                  const change = (latest ?? point.value) - point.value;
                  return (
                    <tr key={`${point.period}-${index}`} className="border-b border-ink/5 last:border-0">
                      <td className="px-4 py-2">
                        P{index + 1} <span className="text-ink-soft/50">({point.period})</span>
                      </td>
                      <td className="px-4 py-2">{show(point.value)}</td>
                      <td className="px-4 py-2">
                        {change === 0 ? "-" : `${change > 0 ? "+" : "−"}${show(Math.abs(change))}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <MiniBarTrend data={history} format={show} />
        </>
      )}
    </div>
  );
}
