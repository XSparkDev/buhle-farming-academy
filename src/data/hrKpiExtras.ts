// Additional HR KPIs implemented using recognised HR measurement
// methodologies (ISO/TC 260 technical specifications, SHRM, CIPD) rather
// than waiting for HR to define standard formulas from scratch, per the
// "Source Hierarchy" instruction: organisation source documents (Level 1)
// take precedence where they exist; recognised professional methodology
// (Level 2) is used everywhere else. See KPI_DEFINITIONS below for the
// exact methodology/source cited per KPI — that array is the ONE
// authoritative registry for every HR KPI in this dashboard (both the 2
// pre-existing KPIs from hrStore.ts and the 19 added here), per the
// "one authoritative registry" requirement — the dashboard, this file's
// calculations, and any future documentation should all read from it
// rather than maintaining separate KPI lists.
//
// KPI COUNT RECONCILIATION (re-derived from the source on this pass, not
// carried over from memory):
//   - [HD-Q3] "KPI Calc 2026" contains exactly 19 KPI-defining rows (R2-R20).
//   - Of those 19, row R7 ("Employee Satisfaction (eNPS)") names ONE row but
//     bundles two conceptually distinct measurements — a generic engagement
//     score and NPS-style promoter/detractor scoring. Per explicit
//     instruction not to collapse separate KPIs into one metric, these are
//     implemented as 2 separate KPI cards (kpi-hr-engagement, kpi-hr-enps).
//   - Staff Absenteeism Rate is NOT in the 19 source rows at all — it is a
//     supplementary metric carried over from the dashboard's original
//     pre-existing demo data, explicitly labelled unconfirmed everywhere it
//     appears.
//   Arithmetic: 19 source rows − 1 (R7, replaced) + 2 (its two replacements)
//   + 1 (supplementary Absenteeism) = 21 distinct KPI metrics implemented.
//   KPI_DEFINITIONS below therefore has exactly 21 entries. Use "21 distinct
//   KPI metrics, tracing to 19 source rows + 1 supplementary metric" as the
//   one consistent framing everywhere in this codebase and its documentation.
//
// Two rendering tiers, to avoid inventing thresholds the source doesn't
// support (see KPI_DEFINITIONS.hasConfiguredThreshold):
//   Tier A — the source document states a real target/goal range for this
//     KPI ([HD-Q3] "KPI Calc 2026"). These render as full RAG KpiCards.
//     The single stated boundary becomes the green threshold; where a
//     graduated amber band was needed and the source only gives one
//     boundary, that amber cutoff is my own reasonable extension — recorded
//     per-KPI in `amberThresholdSource` below and stated in the dashboard's
//     own insight text, never presented as sourced.
//   Tier B — no source target exists. These render as plain informational
//     values (name, value, formula, "Target: Not configured") with no RAG
//     colour, per the instruction not to invent thresholds.
import type { Kpi } from "../types";
import type { Employee } from "./hrStore";
import { loadEmployees, computeTurnoverQuarters } from "./hrStore";
import { loadJson, saveJson, saveJsonSilently } from "./storage";

// --- KPI metadata registry (sections 25/26/33/38) ----------------------

export type KpiImplStatus = "A" | "B" | "C" | "D" | "E";
// A = Implemented / Standard Methodology
// B = Implemented / Organisation Configuration Required
// C = Existing KPI / Methodology Requires Confirmation
// D = Not Implementable From Available Data
// E = Not Applicable / Not Supported by Source

export type ThresholdSource = "organisation-source" | "implementation-default" | "not-applicable";

export interface KpiDefinition {
  id: string;
  name: string;
  methodologySource: string;
  formula: string;
  numerator: string;
  denominator: string;
  frequency: string;
  requiredInputs: string[];
  target: string | null;
  /** Where the GREEN threshold/target came from — never "implementation-default" for Tier A KPIs. */
  greenThresholdSource: ThresholdSource;
  /** Where the AMBER boundary came from — "implementation-default" whenever the source gives only
   * one boundary and a graduated band was added for demonstration purposes. */
  amberThresholdSource: ThresholdSource;
  hasConfiguredThreshold: boolean;
  status: KpiImplStatus;
  notes: string;
}

export const KPI_DEFINITIONS: KpiDefinition[] = [
  {
    id: "kpi-turnover", name: "Staff Turnover Rate",
    methodologySource: "[HD-Q3] KPI Calc 2026 R5 (formal) + Turnover Rate sheets (historical) — see hrStore.ts",
    formula: "Exits ÷ Avg Headcount × 100 (formal); Terminations ÷ Starting Headcount × 100 (historical)",
    numerator: "Exits/Terminations in period", denominator: "Avg or Starting Headcount",
    frequency: "Quarterly", requiredInputs: ["Employee.status", "Employee.startDate", "Employee.exitDate"],
    target: "12% ([HD-Q3] KPI Calc 2026 R5)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "C",
    notes: "Two conflicting source formulas, both implemented and shown; source doesn't resolve which is authoritative.",
  },
  {
    id: "kpi-absenteeism", name: "Staff Absenteeism Rate",
    methodologySource: "ISO/TS 30425:2021 (Workforce Availability) — practical standard; not in any HR source document",
    formula: "Absent Person-Days ÷ Scheduled Person-Days × 100",
    numerator: "Absent person-days", denominator: "Scheduled person-days",
    frequency: "Monthly", requiredInputs: ["AttendanceEntry.scheduledDays", "AttendanceEntry.absentDays"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "C",
    notes: "Not confirmed by any HR document; kept functional, explicitly labelled unconfirmed on the dashboard.",
  },
  {
    id: "kpi-hr-retention", name: "Retention Rate",
    methodologySource: "[HD-Q3] KPI Calc 2026 R6 — organisation's own formula",
    formula: "100 − Turnover Rate (formal Avg Headcount definition)",
    numerator: "n/a (derived)", denominator: "n/a (derived)",
    frequency: "Quarterly", requiredInputs: ["Same as Staff Turnover Rate (formal definition)"],
    target: "≥85% ([HD-Q3] KPI Calc 2026 R6)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Directly complements Turnover Rate from the same employee roster — initially omitted as 'trivially derivable' but the source treats it as its own named KPI with its own target, so it is implemented as its own card.",
  },
  {
    id: "kpi-hr-trainingcompletion", name: "Staff Training Completion Rate",
    methodologySource: "[HD-Q3] KPI Calc 2026 R8 — organisation's own formula",
    formula: "Completed Trainings ÷ Assigned Trainings × 100",
    numerator: "Completed trainings", denominator: "Assigned trainings",
    frequency: "Quarterly", requiredInputs: ["TrainingRecord.assignedTrainings", "TrainingRecord.completedTrainings"],
    target: "≥80% ([HD-Q3] KPI Calc 2026 R8)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Named \"Staff Training Completion Rate\" (not \"Training Completion Rate\") to avoid colliding with the pre-existing Operations KPI of that name, which measures student training completion — a different population and a different metric despite the shared source label.",
  },
  {
    id: "kpi-hr-timetofill", name: "Time to Fill",
    methodologySource: "SHRM — Time-to-Fill (calendar days, requisition open → offer accepted)",
    formula: "Avg(Offer Accepted Date − Requisition Open Date) across filled positions",
    numerator: "Sum of days to fill", denominator: "Number of filled positions",
    frequency: "Quarterly", requiredInputs: ["Vacancy.openDate", "Vacancy.offerAcceptedDate"],
    target: "30-45 days ([HD-Q3] KPI Calc 2026 R2)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Amber band (46-60 days) is a reasonable extension beyond the source's single stated boundary, not itself sourced.",
  },
  {
    id: "kpi-hr-costperhire", name: "Cost per Hire",
    methodologySource: "ISO/TS 30407:2017 — Cost-per-Hire",
    formula: "Total Recruitment Costs ÷ Number of Hires",
    numerator: "Sum of recruitment cost categories (advertising, agency, job board, assessment, background check, technology, events)",
    denominator: "Number of hires",
    frequency: "Quarterly", requiredInputs: ["Vacancy cost categories", "Vacancy.status = Filled"],
    target: "R1,000 - R3,000 ([HD-Q3] KPI Calc 2026 R3)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Cost categories are configurable per ISO/TS 30407's emphasis on transparent inputs; salary/benefits/general overhead excluded per the standard.",
  },
  {
    id: "kpi-hr-offeraccept", name: "Offer Acceptance Rate",
    methodologySource: "SHRM — Offer Acceptance Rate",
    formula: "Offers Accepted ÷ Offers Extended × 100",
    numerator: "Offers accepted", denominator: "Offers extended",
    frequency: "Quarterly", requiredInputs: ["Vacancy.offersExtended", "Vacancy.offersAccepted"],
    target: "≥80% ([HD-Q3] KPI Calc 2026 R4)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Amber band (65-79%) is a reasonable extension beyond the source's single stated boundary.",
  },
  {
    id: "kpi-hr-engagement", name: "Employee Satisfaction / Engagement",
    methodologySource: "ISO 23326:2022 — Employee Engagement Measurement Guidance",
    formula: "Avg(survey score) per period; Response Rate = Respondents ÷ Total Employees × 100",
    numerator: "Sum of survey scores", denominator: "Number of respondents",
    frequency: "Quarterly", requiredInputs: ["EngagementSurvey.respondents", "EngagementSurvey.avgScore"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "B",
    notes: "No source target or defined scale; shown informationally (0-10 scale is an organisation configuration choice).",
  },
  {
    id: "kpi-hr-enps", name: "Employee Net Promoter Score (eNPS)",
    methodologySource: "Standard eNPS methodology (0-10 recommend question; %Promoters − %Detractors)",
    formula: "%Promoters (score 9-10) − %Detractors (score 0-6)",
    numerator: "Promoters − Detractors (as % of respondents)", denominator: "Total respondents",
    frequency: "Quarterly", requiredInputs: ["EnpsSurvey.promoters", "EnpsSurvey.passives", "EnpsSurvey.detractors"],
    target: "Neutral to +20 ([HD-Q3] KPI Calc 2026 R7)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Amber band (below 0) is a reasonable extension beyond the source's single stated boundary.",
  },
  {
    id: "kpi-hr-learninghours", name: "Learning Hours per Employee",
    methodologySource: "ISO/TS 30428 — Average Formalised Training Hours per Employee",
    formula: "Total Formal Training Hours ÷ Employee Population",
    numerator: "Total training hours", denominator: "Active headcount",
    frequency: "Quarterly", requiredInputs: ["TrainingRecord.hours", "Employee count"],
    target: "15-30 hrs/year ([HD-Q3] KPI Calc 2026 R9)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Amber band (8-14 hrs) is a reasonable extension beyond the source's single stated boundary. Uses active headcount, not FTE — no FTE/part-time data exists in any source.",
  },
  {
    id: "kpi-hr-promotionrate", name: "Internal Promotion Rate",
    methodologySource: "Standard workforce-mobility methodology",
    formula: "Employees Promoted in Period ÷ Avg Employee Population × 100",
    numerator: "Promotions in period", denominator: "Avg headcount in period",
    frequency: "Quarterly", requiredInputs: ["PromotionRecord.date", "Employee count"],
    target: "3-8% ([HD-Q3] KPI Calc 2026 R10)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Denominator is total avg headcount (not a narrower 'eligible' population) — no eligibility rule is defined in any source.",
  },
  {
    id: "kpi-hr-policycompliance", name: "Policy Compliance Rate",
    methodologySource: "Standard compliance-assessment methodology",
    formula: "Compliant Assessments ÷ Total Applicable Assessments × 100",
    numerator: "Compliant assessments", denominator: "Total applicable assessments",
    frequency: "Quarterly", requiredInputs: ["PolicyAssessment.compliantCount", "PolicyAssessment.applicableCount"],
    target: "≥95% ([HD-Q3] KPI Calc 2026 R11)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "B",
    notes: "Which policies/assessments count is organisation-specific — configurable via the Policy field on each entry. Amber band (85-94%) is a reasonable extension.",
  },
  {
    id: "kpi-hr-policynoncompliance", name: "Policy Non-Compliance Rate",
    methodologySource: "Standard compliance-assessment methodology",
    formula: "Non-Compliant Assessments ÷ Total Applicable Assessments × 100",
    numerator: "Non-compliant assessments", denominator: "Total applicable assessments",
    frequency: "Quarterly", requiredInputs: ["PolicyAssessment.nonCompliantCount", "PolicyAssessment.applicableCount"],
    target: "≤5% ([HD-Q3] KPI Calc 2026 R12)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "B",
    notes: "Complements Policy Compliance Rate from the same entries; Compliant + Non-Compliant ≤ Applicable (remainder is unresolved).",
  },
  {
    id: "kpi-hr-payrollaccuracy", name: "Payroll Accuracy",
    methodologySource: "Standard payroll operations methodology",
    formula: "Correct Payroll Transactions ÷ Total Payroll Transactions × 100",
    numerator: "Correct transactions", denominator: "Total transactions",
    frequency: "Monthly", requiredInputs: ["PayrollPeriod.totalTransactions", "PayrollPeriod.correctTransactions"],
    target: "99-100% ([HD-Q3] KPI Calc 2026 R13)", greenThresholdSource: "organisation-source", amberThresholdSource: "implementation-default",
    hasConfiguredThreshold: true, status: "A",
    notes: "Amber band (95-98%) is a reasonable extension beyond the source's single stated boundary. Aggregate counts only — no payslips, bank details or salary figures stored.",
  },
  {
    id: "kpi-hr-salarysplit", name: "Salary Split",
    methodologySource: "[HD-Q3] KPI Calc 2026 R14 — organisation-defined as Core vs Support Functions",
    formula: "Core Function Payroll % vs Support Function Payroll %",
    numerator: "Core function payroll cost", denominator: "Total payroll cost",
    frequency: "Quarterly", requiredInputs: ["SalarySplitEntry.corePct"],
    target: "70/30 or 60/40 ([HD-Q3] KPI Calc 2026 R14)", greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "C",
    notes: "Source defines this as Core vs Support Functions split (not gender or pay-type, which were considered and rejected as unsupported interpretations). Shown informationally — a split isn't reducible to one RAG value without inventing a rule.",
  },
  {
    id: "kpi-hr-benefitsctc", name: "Employee Benefits — Cost to Company",
    methodologySource: "[HD-Q3] KPI Calc 2026 R15 — organisation's own formula",
    formula: "Cost per Employee × Subscribed Employees × 12 months",
    numerator: "n/a (direct cost figure)", denominator: "n/a",
    frequency: "Quarterly", requiredInputs: ["BenefitCostEntry.costPerEmployee", "BenefitCostEntry.subscribedCount"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "C",
    notes: "Formula taken directly from the source, not a generic Total Compensation model — the source explicitly defines this calculation.",
  },
  {
    id: "kpi-hr-benefitsutilization", name: "Benefits Utilisation Rate",
    methodologySource: "[HD-Q3] KPI Calc 2026 R16 — standard utilisation methodology",
    formula: "Employees Using Benefit ÷ Eligible Employees × 100",
    numerator: "Enrolled employees", denominator: "Eligible employees",
    frequency: "Quarterly", requiredInputs: ["BenefitEnrollment.eligibleCount", "BenefitEnrollment.enrolledCount"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "B",
    notes: "Calculated per benefit (e.g. Funeral Cover, Wellness Programme) — no source target exists.",
  },
  {
    id: "kpi-hr-femalepct", name: "Diversity Ratio (Female %)",
    methodologySource: "[HD-Q3] KPI Calc 2026 R17 — standard demographic ratio",
    formula: "Female Employees ÷ Total Employees × 100",
    numerator: "Female employees", denominator: "Total employees",
    frequency: "Quarterly", requiredInputs: ["Employee.gender"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "B",
    notes: "Gender is self-reported/assigned in the roster, not inferred from names for real use; no source target exists.",
  },
  {
    id: "kpi-hr-underrepresented", name: "Underrepresented Groups %",
    methodologySource: "ISO 30415:2021 — Diversity & Inclusion (organisation defines the category)",
    formula: "Employees in Defined Group ÷ Total Employees × 100",
    numerator: "Employees in configured group", denominator: "Total employees",
    frequency: "Quarterly", requiredInputs: ["Employee.ageGroup", "configured group definition"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "B",
    notes: "\"Youth\" (18-29) used as the configured example group, reusing the organisation's own ETI terminology from [HD-Q3] Sheet6 rather than inventing a race/ethnicity category with no documented basis.",
  },
  {
    id: "kpi-hr-responsetime", name: "HR Response Time",
    methodologySource: "Standard HR service-delivery methodology",
    formula: "Avg(First Response Time − Request Received Time); SLA Compliance = Requests within SLA ÷ Applicable Requests × 100",
    numerator: "Total response time", denominator: "Number of requests",
    frequency: "Quarterly", requiredInputs: ["HrRequest.receivedAt", "HrRequest.firstResponseAt", "SLA target (configurable)"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "B",
    notes: "SLA target defaults to 48 hours — an organisation-configurable default, not a source-stated figure.",
  },
  {
    id: "kpi-hr-ratio", name: "HR-to-Employee Ratio",
    methodologySource: "Standard HR service-delivery methodology (CIPD-benchmarked, no universal target)",
    formula: "Total Employees ÷ HR Employees",
    numerator: "Total employees", denominator: "HR team headcount (configurable)",
    frequency: "Quarterly", requiredInputs: ["Employee count", "HR team headcount (configurable)"],
    target: null, greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable",
    hasConfiguredThreshold: false, status: "B",
    notes: "CIPD research shows wide variation between organisations — no external benchmark is presented as an organisation target.",
  },
];

// --- Storage keys --------------------------------------------------------

const VACANCIES_KEY = "buhle_hr_vacancies_v1";
const ENGAGEMENT_KEY = "buhle_hr_engagement_v1";
const ENPS_KEY = "buhle_hr_enps_v1";
const TRAINING_KEY = "buhle_hr_training_v1";
const PROMOTIONS_KEY = "buhle_hr_promotions_v1";
const COMPLIANCE_KEY = "buhle_hr_compliance_v1";
const PAYROLL_KEY = "buhle_hr_payroll_v1";
const SALARY_SPLIT_KEY = "buhle_hr_salarysplit_v1";
const BENEFITS_CTC_KEY = "buhle_hr_benefitsctc_v1";
const BENEFITS_UTIL_KEY = "buhle_hr_benefitsutil_v1";
const HR_REQUESTS_KEY = "buhle_hr_requests_v1";
const HR_CONFIG_KEY = "buhle_hr_config_v1";

// --- Data models -----------------------------------------------------------

export interface RecruitmentCosts {
  advertising: number;
  agencyFees: number;
  jobBoard: number;
  assessment: number;
  backgroundCheck: number;
  technology: number;
  events: number;
}

export interface Vacancy {
  id: string;
  position: string;
  openDate: string;
  offerAcceptedDate?: string;
  offersExtended: number;
  offersAccepted: number;
  status: "Open" | "Filled";
  costs: RecruitmentCosts;
}

export interface EngagementSurvey {
  id: string;
  period: string;
  respondents: number;
  totalEmployees: number;
  avgScore: number; // 0-10 scale, organisation-configured
}

export interface EnpsSurvey {
  id: string;
  period: string;
  promoters: number;
  passives: number;
  detractors: number;
}

export interface TrainingRecord {
  id: string;
  period: string;
  totalHours: number;
  employeePopulation: number;
  // Feeds Staff Training Completion Rate ([HD-Q3] KPI Calc 2026 R8).
  assignedTrainings: number;
  completedTrainings: number;
}

export interface PromotionRecord {
  id: string;
  employeeId: string;
  date: string;
  previousRole: string;
  newRole: string;
}

export interface PolicyAssessment {
  id: string;
  policy: string;
  period: string;
  applicableCount: number;
  compliantCount: number;
  nonCompliantCount: number;
}

export interface PayrollPeriod {
  id: string;
  period: string;
  totalTransactions: number;
  correctTransactions: number;
}

export interface SalarySplitEntry {
  id: string;
  period: string;
  corePct: number; // Core Functions % of payroll, per [HD-Q3] KPI Calc 2026 R14
}

export interface BenefitCostEntry {
  id: string;
  period: string;
  costPerEmployee: number;
  subscribedCount: number;
}

export interface BenefitEnrollment {
  id: string;
  benefitName: string;
  period: string;
  eligibleCount: number;
  enrolledCount: number;
}

export interface HrRequest {
  id: string;
  receivedAt: string; // ISO datetime
  firstResponseAt: string; // ISO datetime
  category: string;
}

// Which Employee attribute counts as "underrepresented" for the
// Underrepresented Groups % KPI — [HD-Q3] R18 gives no definition at all, so
// this must be organisation-configured rather than hard-coded to one
// interpretation. "Youth" reuses the organisation's own ETI terminology
// ([HD-Q3] Sheet6); "Female" is offered as an alternative example. Neither
// is presented as the organisation's confirmed definition — see the
// Organisation Configuration panel in HrKpiExtras.tsx.
export type UnderrepresentedGroupBasis = "Youth" | "Female";

export interface HrConfig {
  hrTeamHeadcount: number;
  slaTargetHours: number;
  underrepresentedGroupBasis: UnderrepresentedGroupBasis;
}

// --- Seed data (synthetic, fictional; formulas match KPI_DEFINITIONS) ----

const SEED_VACANCIES: Vacancy[] = [
  { id: "v1", position: "Farm Worker", openDate: "2026-04-01", offerAcceptedDate: "2026-04-30", offersExtended: 2, offersAccepted: 1, status: "Filled", costs: { advertising: 500, agencyFees: 0, jobBoard: 400, assessment: 0, backgroundCheck: 0, technology: 0, events: 0 } },
  { id: "v2", position: "Training Officer", openDate: "2026-04-15", offerAcceptedDate: "2026-05-25", offersExtended: 3, offersAccepted: 2, status: "Filled", costs: { advertising: 800, agencyFees: 1200, jobBoard: 200, assessment: 0, backgroundCheck: 0, technology: 0, events: 0 } },
  { id: "v3", position: "Bookkeeper", openDate: "2026-05-01", offerAcceptedDate: "2026-06-20", offersExtended: 2, offersAccepted: 1, status: "Filled", costs: { advertising: 600, agencyFees: 0, jobBoard: 300, assessment: 400, backgroundCheck: 200, technology: 0, events: 0 } },
  { id: "v4", position: "Maintenance Technician", openDate: "2026-06-01", offerAcceptedDate: "2026-06-25", offersExtended: 1, offersAccepted: 1, status: "Filled", costs: { advertising: 400, agencyFees: 0, jobBoard: 300, assessment: 0, backgroundCheck: 0, technology: 0, events: 0 } },
  { id: "v5", position: "HR Assistant", openDate: "2026-07-05", offerAcceptedDate: "2026-08-10", offersExtended: 2, offersAccepted: 2, status: "Filled", costs: { advertising: 700, agencyFees: 800, jobBoard: 300, assessment: 0, backgroundCheck: 0, technology: 0, events: 0 } },
  { id: "v6", position: "Videographer", openDate: "2026-07-20", offerAcceptedDate: "2026-09-05", offersExtended: 3, offersAccepted: 1, status: "Filled", costs: { advertising: 900, agencyFees: 1200, jobBoard: 300, assessment: 200, backgroundCheck: 0, technology: 0, events: 0 } },
];

const SEED_ENGAGEMENT: EngagementSurvey[] = [
  { id: "eng1", period: "2026-Q3", respondents: 44, totalEmployees: 52, avgScore: 7.2 },
];

const SEED_ENPS: EnpsSurvey[] = [
  { id: "enps1", period: "2026-Q3", promoters: 18, passives: 16, detractors: 10 },
];

const SEED_TRAINING: TrainingRecord[] = [
  { id: "tr1", period: "2026-Q3", totalHours: 380, employeePopulation: 24, assignedTrainings: 30, completedTrainings: 24 },
];

const SEED_PROMOTIONS: PromotionRecord[] = [
  { id: "pr1", employeeId: "e19", date: "2026-05-15", previousRole: "Training Officer", newRole: "Senior Training Officer" },
  { id: "pr2", employeeId: "e16", date: "2026-08-01", previousRole: "Poultry Production", newRole: "Animal Production Supervisor" },
];

const SEED_COMPLIANCE: PolicyAssessment[] = [
  { id: "pc1", policy: "Code of Conduct", period: "2026-Q3", applicableCount: 29, compliantCount: 27, nonCompliantCount: 2 },
];

const SEED_PAYROLL: PayrollPeriod[] = [
  { id: "pp1", period: "2026-09", totalTransactions: 29, correctTransactions: 29 },
];

const SEED_SALARY_SPLIT: SalarySplitEntry[] = [
  // Matches [HD-Q3] KPI Calc 2026 R14's own stated Q1 2026 actual value.
  { id: "ss1", period: "2026-Q3", corePct: 55 },
];

const SEED_BENEFITS_CTC: BenefitCostEntry[] = [
  // Cost-per-employee and subscriber count taken from [HD-Q3] KPI Calc 2026
  // R15's own stated inputs; formula applied per the source's own definition.
  { id: "bc1", period: "2026-Q3", costPerEmployee: 52.5, subscribedCount: 27 },
];

const SEED_BENEFITS_UTIL: BenefitEnrollment[] = [
  { id: "bu1", benefitName: "Funeral Cover", period: "2026-Q3", eligibleCount: 29, enrolledCount: 27 },
  { id: "bu2", benefitName: "Wellness Programme", period: "2026-Q3", eligibleCount: 29, enrolledCount: 15 },
];

const SEED_HR_REQUESTS: HrRequest[] = [
  { id: "hr1", receivedAt: "2026-09-01T08:00:00", firstResponseAt: "2026-09-01T12:00:00", category: "Leave Query" },
  { id: "hr2", receivedAt: "2026-09-02T09:00:00", firstResponseAt: "2026-09-02T21:00:00", category: "Payroll Query" },
  { id: "hr3", receivedAt: "2026-09-03T10:00:00", firstResponseAt: "2026-09-05T10:00:00", category: "Grievance" },
  { id: "hr4", receivedAt: "2026-09-05T08:00:00", firstResponseAt: "2026-09-05T14:00:00", category: "Onboarding" },
  { id: "hr5", receivedAt: "2026-09-08T08:00:00", firstResponseAt: "2026-09-11T08:00:00", category: "Benefits Query" },
  { id: "hr6", receivedAt: "2026-09-10T08:00:00", firstResponseAt: "2026-09-11T08:00:00", category: "Leave Query" },
  { id: "hr7", receivedAt: "2026-09-15T08:00:00", firstResponseAt: "2026-09-15T18:00:00", category: "Policy Query" },
  { id: "hr8", receivedAt: "2026-09-18T08:00:00", firstResponseAt: "2026-09-19T14:00:00", category: "Payroll Query" },
];

const SEED_HR_CONFIG: HrConfig = { hrTeamHeadcount: 2, slaTargetHours: 48, underrepresentedGroupBasis: "Youth" };

// --- Load/save/reset (each follows the same silent-seed pattern as hrStore.ts) ---

function makeStore<T>(key: string, seed: T) {
  return {
    load(): T {
      const stored = loadJson<T>(key);
      if (stored !== null) return stored;
      saveJsonSilently(key, seed);
      return seed;
    },
    save(value: T): void {
      saveJson(key, value);
    },
    reset(): T {
      saveJson(key, seed);
      return seed;
    },
  };
}

export const vacancyStore = makeStore<Vacancy[]>(VACANCIES_KEY, SEED_VACANCIES);
export const engagementStore = makeStore<EngagementSurvey[]>(ENGAGEMENT_KEY, SEED_ENGAGEMENT);
export const enpsStore = makeStore<EnpsSurvey[]>(ENPS_KEY, SEED_ENPS);
export const trainingStore = makeStore<TrainingRecord[]>(TRAINING_KEY, SEED_TRAINING);
export const promotionStore = makeStore<PromotionRecord[]>(PROMOTIONS_KEY, SEED_PROMOTIONS);
export const complianceStore = makeStore<PolicyAssessment[]>(COMPLIANCE_KEY, SEED_COMPLIANCE);
export const payrollStore = makeStore<PayrollPeriod[]>(PAYROLL_KEY, SEED_PAYROLL);
export const salarySplitStore = makeStore<SalarySplitEntry[]>(SALARY_SPLIT_KEY, SEED_SALARY_SPLIT);
export const benefitsCtcStore = makeStore<BenefitCostEntry[]>(BENEFITS_CTC_KEY, SEED_BENEFITS_CTC);
export const benefitsUtilStore = makeStore<BenefitEnrollment[]>(BENEFITS_UTIL_KEY, SEED_BENEFITS_UTIL);
export const hrRequestStore = makeStore<HrRequest[]>(HR_REQUESTS_KEY, SEED_HR_REQUESTS);
export const hrConfigStore = makeStore<HrConfig>(HR_CONFIG_KEY, SEED_HR_CONFIG);

export function resetAllHrExtras(): void {
  [vacancyStore, engagementStore, enpsStore, trainingStore, promotionStore, complianceStore, payrollStore,
    salarySplitStore, benefitsCtcStore, benefitsUtilStore, hrRequestStore].forEach((s) => s.reset());
  hrConfigStore.reset();
}

// --- Calculations ----------------------------------------------------------

function safeDiv(n: number, d: number): number {
  return d > 0 ? n / d : 0;
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeTimeToFill(vacancies: Vacancy[]) {
  const filled = vacancies.filter((v) => v.status === "Filled" && v.offerAcceptedDate);
  if (filled.length === 0) return { days: 0, count: 0 };
  const totalDays = filled.reduce((sum, v) => {
    const days = (new Date(v.offerAcceptedDate! + "T00:00:00").getTime() - new Date(v.openDate + "T00:00:00").getTime()) / 86400000;
    return sum + days;
  }, 0);
  return { days: round2(totalDays / filled.length), count: filled.length };
}

export function computeCostPerHire(vacancies: Vacancy[]) {
  const filled = vacancies.filter((v) => v.status === "Filled");
  if (filled.length === 0) return { cost: 0, totalCost: 0, hires: 0 };
  const totalCost = filled.reduce((sum, v) => {
    const c = v.costs;
    return sum + c.advertising + c.agencyFees + c.jobBoard + c.assessment + c.backgroundCheck + c.technology + c.events;
  }, 0);
  return { cost: round2(totalCost / filled.length), totalCost, hires: filled.length };
}

export function computeOfferAcceptanceRate(vacancies: Vacancy[]) {
  const extended = vacancies.reduce((sum, v) => sum + v.offersExtended, 0);
  const accepted = vacancies.reduce((sum, v) => sum + v.offersAccepted, 0);
  return { rate: round2(safeDiv(accepted, extended) * 100), extended, accepted };
}

export function computeEnps(surveys: EnpsSurvey[]) {
  const latest = [...surveys].sort((a, b) => a.period.localeCompare(b.period)).pop();
  if (!latest) return { score: 0, respondents: 0, pctPromoters: 0, pctDetractors: 0, period: "" };
  const total = latest.promoters + latest.passives + latest.detractors;
  const pctPromoters = round2(safeDiv(latest.promoters, total) * 100);
  const pctDetractors = round2(safeDiv(latest.detractors, total) * 100);
  return { score: round2(pctPromoters - pctDetractors), respondents: total, pctPromoters, pctDetractors, period: latest.period };
}

export function computeEngagement(surveys: EngagementSurvey[]) {
  const latest = [...surveys].sort((a, b) => a.period.localeCompare(b.period)).pop();
  if (!latest) return { avgScore: 0, responseRate: 0, period: "" };
  return { avgScore: latest.avgScore, responseRate: round2(safeDiv(latest.respondents, latest.totalEmployees) * 100), period: latest.period };
}

export function computeLearningHours(training: TrainingRecord[]) {
  const latest = [...training].sort((a, b) => a.period.localeCompare(b.period)).pop();
  if (!latest) return { hours: 0, period: "" };
  return { hours: round2(safeDiv(latest.totalHours, latest.employeePopulation)), period: latest.period };
}

export function computeTrainingCompletion(training: TrainingRecord[]) {
  const latest = [...training].sort((a, b) => a.period.localeCompare(b.period)).pop();
  if (!latest) return { rate: 0, period: "" };
  return { rate: round2(safeDiv(latest.completedTrainings, latest.assignedTrainings) * 100), period: latest.period };
}

export function computePromotionRate(promotions: PromotionRecord[], employees: Employee[], periodPrefix: string) {
  const count = promotions.filter((p) => p.date.startsWith(periodPrefix)).length;
  const avgHeadcount = employees.filter((e) => e.status === "Active").length;
  return { rate: round2(safeDiv(count, avgHeadcount) * 100), count, avgHeadcount };
}

export function computeCompliance(assessments: PolicyAssessment[]) {
  const latest = [...assessments].sort((a, b) => a.period.localeCompare(b.period)).pop();
  if (!latest) return { complianceRate: 0, nonComplianceRate: 0, period: "" };
  return {
    complianceRate: round2(safeDiv(latest.compliantCount, latest.applicableCount) * 100),
    nonComplianceRate: round2(safeDiv(latest.nonCompliantCount, latest.applicableCount) * 100),
    period: latest.period,
  };
}

export function computePayrollAccuracy(periods: PayrollPeriod[]) {
  const latest = [...periods].sort((a, b) => a.period.localeCompare(b.period)).pop();
  if (!latest) return { accuracy: 0, period: "" };
  return { accuracy: round2(safeDiv(latest.correctTransactions, latest.totalTransactions) * 100), period: latest.period };
}

export function computeBenefitsCtc(entries: BenefitCostEntry[]) {
  const latest = [...entries].sort((a, b) => a.period.localeCompare(b.period)).pop();
  if (!latest) return { total: 0, period: "" };
  return { total: round2(latest.costPerEmployee * latest.subscribedCount * 12), period: latest.period };
}

export function computeBenefitsUtilization(entries: BenefitEnrollment[]) {
  const periods = Array.from(new Set(entries.map((e) => e.period))).sort();
  const latestPeriod = periods[periods.length - 1];
  return entries
    .filter((e) => e.period === latestPeriod)
    .map((e) => ({ benefitName: e.benefitName, rate: round2(safeDiv(e.enrolledCount, e.eligibleCount) * 100) }));
}

export function computeDiversity(employees: Employee[], underrepresentedBasis: UnderrepresentedGroupBasis) {
  const active = employees.filter((e) => e.status === "Active");
  const female = active.filter((e) => e.gender === "Female").length;
  const underrepresentedCount =
    underrepresentedBasis === "Youth"
      ? active.filter((e) => e.ageGroup === "Youth").length
      : active.filter((e) => e.gender === "Female").length;
  return {
    femalePct: round2(safeDiv(female, active.length) * 100),
    underrepresentedPct: round2(safeDiv(underrepresentedCount, active.length) * 100),
    underrepresentedBasis,
    total: active.length,
  };
}

export function computeHrResponseTime(requests: HrRequest[], slaTargetHours: number) {
  if (requests.length === 0) return { avgHours: 0, slaCompliance: 0, count: 0 };
  const hoursList = requests.map((r) => (new Date(r.firstResponseAt).getTime() - new Date(r.receivedAt).getTime()) / 3600000);
  const avgHours = round2(hoursList.reduce((a, b) => a + b, 0) / hoursList.length);
  const withinSla = hoursList.filter((h) => h <= slaTargetHours).length;
  return { avgHours, slaCompliance: round2(safeDiv(withinSla, hoursList.length) * 100), count: requests.length };
}

export function computeHrRatio(employees: Employee[], hrTeamHeadcount: number) {
  const active = employees.filter((e) => e.status === "Active").length;
  return { total: active, hrTeamHeadcount, ratio: hrTeamHeadcount > 0 ? round2(active / hrTeamHeadcount) : 0 };
}

// --- Tier A: KPI cards with source-stated targets (merged into useLiveKpis) ---

function tierAKpi(partial: Omit<Kpi, "department" | "measurementFrequency">): Kpi {
  return { ...partial, department: "Human Resources", measurementFrequency: "quarterly" };
}

export function buildTierAHrKpis(): Kpi[] {
  const employees = loadEmployees();
  const vacancies = vacancyStore.load();
  const enps = enpsStore.load();
  const training = trainingStore.load();
  const promotions = promotionStore.load();
  const compliance = complianceStore.load();
  const payroll = payrollStore.load();

  const ttf = computeTimeToFill(vacancies);
  const cph = computeCostPerHire(vacancies);
  const oar = computeOfferAcceptanceRate(vacancies);
  const enpsResult = computeEnps(enps);
  const learning = computeLearningHours(training);
  const trainingCompletion = computeTrainingCompletion(training);
  const promo = computePromotionRate(promotions, employees, "2026"); // promotions within 2026 YTD
  const comp = computeCompliance(compliance);
  const payrollAcc = computePayrollAccuracy(payroll);
  const turnoverQuarters = computeTurnoverQuarters(employees, [{ year: 2026, q: 1 }, { year: 2026, q: 2 }, { year: 2026, q: 3 }]);
  const latestTurnover = turnoverQuarters[turnoverQuarters.length - 1];
  const retentionRate = latestTurnover ? round2(100 - latestTurnover.formalRate) : 0;

  const h = (v: number) => [{ period: "Current", value: v }];

  // Which source each KPI needs; a KPI whose source is empty has no figures (empty
  // history) and is left out of the dashboard instead of showing a misleading 0.
  const hasSource: Record<string, boolean> = {
    "kpi-hr-retention": !!latestTurnover && employees.length > 0,
    "kpi-hr-trainingcompletion": training.length > 0,
    "kpi-hr-timetofill": vacancies.length > 0,
    "kpi-hr-costperhire": vacancies.length > 0,
    "kpi-hr-offeraccept": vacancies.length > 0,
    "kpi-hr-enps": enps.length > 0,
    "kpi-hr-learninghours": training.length > 0,
    "kpi-hr-promotionrate": employees.length > 0,
    "kpi-hr-policycompliance": compliance.length > 0,
    "kpi-hr-policynoncompliance": compliance.length > 0,
    "kpi-hr-payrollaccuracy": payroll.length > 0,
  };

  return [
    tierAKpi({
      id: "kpi-hr-retention", name: "Retention Rate", unit: "percent",
      currentValue: retentionRate, previousValue: retentionRate, target: 85,
      greenThreshold: 85, amberThreshold: 75, lowerIsBetter: false,
      history: h(retentionRate), owner: "HR Manager",
      insight: `100 − Turnover Rate (formal definition) = 100 − ${latestTurnover?.formalRate ?? 0}% for ${latestTurnover?.period ?? "—"}. Source target [HD-Q3] KPI Calc 2026: ≥85%.`,
    }),
    tierAKpi({
      id: "kpi-hr-trainingcompletion", name: "Staff Training Completion Rate", unit: "percent",
      currentValue: trainingCompletion.rate, previousValue: trainingCompletion.rate, target: 80,
      greenThreshold: 80, amberThreshold: 65, lowerIsBetter: false,
      history: h(trainingCompletion.rate), owner: "HR Manager",
      insight: `Completed ÷ assigned trainings for ${trainingCompletion.period}. Source target [HD-Q3] KPI Calc 2026 R8: ≥80%. Named distinctly from the existing Operations "Training Completion Rate" (student metric).`,
    }),
    tierAKpi({
      id: "kpi-hr-timetofill", name: "Time to Fill", unit: "days",
      currentValue: ttf.days, previousValue: ttf.days, target: 37.5,
      greenThreshold: 45, amberThreshold: 60, lowerIsBetter: true,
      history: h(ttf.days), owner: "HR Manager",
      insight: `SHRM methodology: avg(offer accepted − requisition open) across ${ttf.count} filled positions. Source target [HD-Q3] KPI Calc 2026: 30-45 days.`,
    }),
    tierAKpi({
      id: "kpi-hr-costperhire", name: "Cost per Hire", unit: "currency",
      currentValue: cph.cost, previousValue: cph.cost, target: 2000,
      greenThreshold: 3000, amberThreshold: 4500, lowerIsBetter: true,
      history: h(cph.cost), owner: "HR Manager",
      insight: `ISO/TS 30407:2017: total recruitment cost ÷ hires (${cph.hires} hires, R${cph.totalCost.toLocaleString("en-ZA")} total). Source target [HD-Q3]: R1,000-R3,000.`,
    }),
    tierAKpi({
      id: "kpi-hr-offeraccept", name: "Offer Acceptance Rate", unit: "percent",
      currentValue: oar.rate, previousValue: oar.rate, target: 80,
      greenThreshold: 80, amberThreshold: 65, lowerIsBetter: false,
      history: h(oar.rate), owner: "HR Manager",
      insight: `SHRM methodology: ${oar.accepted} accepted ÷ ${oar.extended} extended. Source target [HD-Q3] KPI Calc 2026: ≥80%.`,
    }),
    tierAKpi({
      id: "kpi-hr-enps", name: "Employee Net Promoter Score (eNPS)", unit: "ratio",
      currentValue: enpsResult.score, previousValue: enpsResult.score, target: 10,
      greenThreshold: 0, amberThreshold: -20, lowerIsBetter: false,
      history: h(enpsResult.score), owner: "HR Manager",
      insight: `Standard eNPS: %Promoters (${enpsResult.pctPromoters}%) − %Detractors (${enpsResult.pctDetractors}%), ${enpsResult.respondents} respondents in ${enpsResult.period}. Source target [HD-Q3]: Neutral to +20.`,
    }),
    tierAKpi({
      id: "kpi-hr-learninghours", name: "Learning Hours per Employee", unit: "count",
      currentValue: learning.hours, previousValue: learning.hours, target: 22.5,
      greenThreshold: 15, amberThreshold: 8, lowerIsBetter: false,
      history: h(learning.hours), owner: "HR Manager",
      insight: `ISO/TS 30428: total training hours ÷ active headcount for ${learning.period}. Source target [HD-Q3]: 15-30 hrs/year.`,
    }),
    tierAKpi({
      id: "kpi-hr-promotionrate", name: "Internal Promotion Rate", unit: "percent",
      currentValue: promo.rate, previousValue: promo.rate, target: 5.5,
      greenThreshold: 3, amberThreshold: 1.5, lowerIsBetter: false,
      history: h(promo.rate), owner: "HR Manager",
      insight: `${promo.count} promotions ÷ ${promo.avgHeadcount} avg headcount (2026 YTD). Source target [HD-Q3] KPI Calc 2026: 3-8%.`,
    }),
    tierAKpi({
      id: "kpi-hr-policycompliance", name: "Policy Compliance Rate", unit: "percent",
      currentValue: comp.complianceRate, previousValue: comp.complianceRate, target: 95,
      greenThreshold: 95, amberThreshold: 85, lowerIsBetter: false,
      history: h(comp.complianceRate), owner: "HR Manager",
      insight: `Compliant assessments ÷ applicable assessments for ${comp.period}. Source target [HD-Q3] KPI Calc 2026: ≥95%.`,
    }),
    tierAKpi({
      id: "kpi-hr-policynoncompliance", name: "Policy Non-Compliance Rate", unit: "percent",
      currentValue: comp.nonComplianceRate, previousValue: comp.nonComplianceRate, target: 5,
      greenThreshold: 5, amberThreshold: 15, lowerIsBetter: true,
      history: h(comp.nonComplianceRate), owner: "HR Manager",
      insight: `Non-compliant assessments ÷ applicable assessments for ${comp.period}. Source target [HD-Q3] KPI Calc 2026: ≤5%.`,
    }),
    tierAKpi({
      id: "kpi-hr-payrollaccuracy", name: "Payroll Accuracy", unit: "percent",
      currentValue: payrollAcc.accuracy, previousValue: payrollAcc.accuracy, target: 99.5,
      greenThreshold: 99, amberThreshold: 95, lowerIsBetter: false,
      history: h(payrollAcc.accuracy), owner: "HR Manager",
      insight: `Correct ÷ total payroll transactions for ${payrollAcc.period}. Source target [HD-Q3] KPI Calc 2026: 99-100%.`,
    }),
  ].map((k) => (hasSource[k.id] ? k : { ...k, history: [] }));
}

// --- Tier B: informational values, no RAG (no source target) ---

export interface TierBMetric {
  id: string;
  name: string;
  value: string;
  formula: string;
  source: string;
}

export function buildTierBMetrics(): TierBMetric[] {
  const employees = loadEmployees();
  const engagement = computeEngagement(engagementStore.load());
  const salarySplit = salarySplitStore.load();
  const latestSplit = [...salarySplit].sort((a, b) => a.period.localeCompare(b.period)).pop();
  const ctc = computeBenefitsCtc(benefitsCtcStore.load());
  const util = computeBenefitsUtilization(benefitsUtilStore.load());
  const config = hrConfigStore.load();
  const diversity = computeDiversity(employees, config.underrepresentedGroupBasis);
  const responseTime = computeHrResponseTime(hrRequestStore.load(), config.slaTargetHours);
  const ratio = computeHrRatio(employees, config.hrTeamHeadcount);

  return [
    {
      id: "kpi-hr-engagement", name: "Employee Satisfaction / Engagement",
      value: engagement.period ? `${engagement.avgScore}/10 (${engagement.responseRate}% response rate, ${engagement.period})` : "No data yet",
      formula: "Avg survey score; Response Rate = Respondents ÷ Total Employees × 100",
      source: "ISO 23326:2022 — no source target defined",
    },
    {
      id: "kpi-hr-salarysplit", name: "Salary Split (Core vs Support Functions)",
      value: latestSplit ? `Core ${latestSplit.corePct}% / Support ${100 - latestSplit.corePct}%` : "No data yet",
      formula: "Core Function Payroll % vs Support Function Payroll %",
      source: "[HD-Q3] KPI Calc 2026 R14 — target 70/30 or 60/40 (shown informationally, not reducible to one RAG value)",
    },
    {
      id: "kpi-hr-benefitsctc", name: "Employee Benefits — Cost to Company",
      value: ctc.period ? `R${ctc.total.toLocaleString("en-ZA")} (${ctc.period})` : "No data yet",
      formula: "Cost per Employee × Subscribed Employees × 12 months",
      source: "[HD-Q3] KPI Calc 2026 R15 — organisation's own formula, no numeric target",
    },
    {
      id: "kpi-hr-benefitsutilization", name: "Benefits Utilisation Rate",
      value: util.map((u) => `${u.benefitName}: ${u.rate}%`).join(", ") || "No data yet",
      formula: "Enrolled ÷ Eligible × 100, per benefit",
      source: "[HD-Q3] KPI Calc 2026 R16 — no source target",
    },
    {
      id: "kpi-hr-femalepct", name: "Diversity Ratio (Female %)",
      value: diversity.total ? `${diversity.femalePct}% of ${diversity.total} active employees` : "No data yet",
      formula: "Female Employees ÷ Total Employees × 100",
      source: "[HD-Q3] KPI Calc 2026 R17 — no source target",
    },
    {
      id: "kpi-hr-underrepresented", name: `Underrepresented Groups % (basis: ${diversity.underrepresentedBasis}, configurable below)`,
      value: diversity.total ? `${diversity.underrepresentedPct}% of ${diversity.total} active employees` : "No data yet",
      formula: "Employees in configured group ÷ Total Employees × 100",
      source: "ISO 30415:2021 — no source target; the underrepresented group is organisation-configured, not hard-coded — change it in Organisation Configuration below",
    },
    {
      id: "kpi-hr-responsetime", name: "HR Response Time",
      value: responseTime.count ? `${responseTime.avgHours} hrs avg; ${responseTime.slaCompliance}% within ${config.slaTargetHours}hr SLA (${responseTime.count} requests)` : "No data yet",
      formula: "Avg(First Response − Received); SLA Compliance = Within-SLA ÷ Applicable × 100",
      source: "Standard HR service delivery — SLA target is an organisation-configurable default (48h), not source-stated",
    },
    {
      id: "kpi-hr-ratio", name: "HR-to-Employee Ratio",
      value: ratio.total ? `1 : ${ratio.ratio} (${ratio.total} employees, ${ratio.hrTeamHeadcount} HR staff)` : "No data yet",
      formula: "Total Employees ÷ HR Employees",
      source: "CIPD-benchmarked — no universal target; HR team headcount is organisation-configurable",
    },
  ];
}
