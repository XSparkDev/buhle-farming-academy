// KPIs of the departments without a dedicated data-entry section (Operations,
// Commercial Farming, Marketing, Alumni). Their figures are entered one value per
// period on the department page and stored in department_kpi_entries.
import type { Department, Kpi, Role } from "../types";
import { formatAnyPeriod, type EntryPeriodKind } from "./dates";
import { getDeptKpiEntries } from "./storage";

export interface DeptKpiDef {
  kpiId: string;
  department: Department;
  role: Role;
  periodKind: EntryPeriodKind;
  /** What to type, in plain words. */
  valueLabel: string;
  isPercent: boolean;
}

export const DEPT_KPIS: DeptKpiDef[] = [
  { kpiId: "kpi-enrolment", department: "Operations", role: "operations", periodKind: "term", valueLabel: "Students enrolled", isPercent: false },
  { kpiId: "kpi-completion", department: "Operations", role: "operations", periodKind: "term", valueLabel: "Completion rate (%)", isPercent: true },
  { kpiId: "kpi-farmrevenue", department: "Commercial Farming", role: "farm", periodKind: "month", valueLabel: "Farm revenue (R)", isPercent: false },
  { kpiId: "kpi-mortality", department: "Commercial Farming", role: "farm", periodKind: "week", valueLabel: "Mortality rate (%)", isPercent: true },
  { kpiId: "kpi-enquiries", department: "Marketing", role: "marketing", periodKind: "month", valueLabel: "Enquiries received", isPercent: false },
  { kpiId: "kpi-conversion", department: "Marketing", role: "marketing", periodKind: "month", valueLabel: "Enquiries that enrolled (%)", isPercent: true },
  { kpiId: "kpi-alumni", department: "Alumni", role: "alumni", periodKind: "quarter", valueLabel: "Alumni economically active (%)", isPercent: true },
];

/** Fills in each department KPI from its entered figures (oldest to newest period).
 * KPIs with no figures keep an empty history and are left off the dashboard. */
export function applyDeptKpiEntries(kpis: Kpi[]): Kpi[] {
  const entries = getDeptKpiEntries();
  return kpis.map((kpi) => {
    if (!DEPT_KPIS.some((d) => d.kpiId === kpi.id)) return kpi;
    const rows = entries.filter((e) => e.kpiId === kpi.id).sort((a, b) => a.period.localeCompare(b.period));
    if (!rows.length) return kpi;
    const latest = rows[rows.length - 1];
    const prev = rows.length > 1 ? rows[rows.length - 2] : latest;
    return {
      ...kpi,
      currentValue: latest.value,
      previousValue: prev.value,
      history: rows.map((r) => ({ period: r.period, value: r.value })),
      insight: `Entered by ${kpi.department} for ${formatAnyPeriod(latest.period)}${latest.notes ? ` — ${latest.notes}` : ""}.`,
    };
  });
}
