/**
 * Where a dashboard figure comes from: the step of the department's submission
 * whose register feeds a KPI. Used to open that register from the KPI's card.
 */
import type { Department } from "../types";
import { ACADEMY_SECTION_KPIS } from "./academyEngine";
import { sectionForAlumniKpi } from "./alumniEngine";
import { BD_SECTION_KPIS } from "./businessDevelopmentEngine";
import { sectionForFarmingKpi } from "./farmingEngine";
import { sectionForKpi as financeSectionLabel } from "./financeEngine";
import { HR_KPI_IDS } from "./hrEngine";
import { sectionForMarketingKpi } from "./marketingEngine";
import { sectionForKpi as operationsSection } from "./operationsEngine";

const FINANCE_STEPS: Record<string, string> = {
  Revenue: "revenue",
  "Cash Flow": "cashFlow",
  Budgets: "budgets",
  Debtors: "debtors",
  Creditors: "creditors",
  Profitability: "profitability",
};

const HR_STEPS: Record<string, string> = {
  [HR_KPI_IDS.absenteeism]: "attendance",
  [HR_KPI_IDS.leaveUtilisation]: "leave",
  [HR_KPI_IDS.performance]: "performance",
  [HR_KPI_IDS.turnover]: "turnover",
  [HR_KPI_IDS.trainingCompletion]: "skills",
  [HR_KPI_IDS.openVacancies]: "vacancies",
  [HR_KPI_IDS.timeToFill]: "vacancies",
  [HR_KPI_IDS.costPerHire]: "vacancies",
  [HR_KPI_IDS.offerAcceptance]: "vacancies",
};

const fromLists = (lists: Record<string, string[]>, kpiId: string) =>
  Object.entries(lists).find(([, ids]) => ids.includes(kpiId))?.[0] ?? null;

export function sectionForDashboardKpi(department: Department, kpiId: string): string | null {
  switch (department) {
    case "Finance":
      return FINANCE_STEPS[financeSectionLabel(kpiId)] ?? null;
    case "Human Resources":
      return HR_STEPS[kpiId] ?? null;
    case "Operations":
      return operationsSection(kpiId);
    case "Marketing":
      return sectionForMarketingKpi(kpiId);
    case "Commercial Farming":
      return sectionForFarmingKpi(kpiId);
    case "Alumni":
      return sectionForAlumniKpi(kpiId);
    case "Academy":
      return fromLists(ACADEMY_SECTION_KPIS, kpiId);
    case "Business Development":
      return fromLists(BD_SECTION_KPIS, kpiId);
    default:
      return null;
  }
}

export const riskCentreFor = (department: Department) => `/risk-centre?department=${encodeURIComponent(department)}`;
