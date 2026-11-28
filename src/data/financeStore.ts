// Finance demonstration data layer.
//
// CONFIRMED KPIs (Finance Manager answered "Yes" to [FQ] Question 3):
// Total Revenue, Operating Surplus/Deficit, Donor Funding Secured. Plus the
// two early-warning triggers from [FQ] Question 4 (income below budget /
// expenses above budget) and the category breakdown requested in [FQ]
// Question 5.
//
// AUTHORITATIVE FINANCE KPI COUNT: 3 confirmed + 2 added this pass = 5.
// Unlike HR (which has a 19-row "KPI Calc 2026" document naming specific
// KPIs), Finance has no equivalent list — [FQ] Q3 confirms exactly 3 named
// KPIs, and the Budget Monitor is raw budget/actual data, not a KPI
// definitions document. Two further metrics are added here because they are
// directly, explicitly present in the Budget Monitor's own structure and
// require zero new inputs (both derive from data already being entered):
//   - Accumulated Cash Flow Position — the Budget Monitor's own "Sum. Annual
//     Budget 2026" sheet (rows 25-28) and its dedicated "Graph - Accumulated
//     Cash Flow" sheet track a cumulative running cash position (budget vs
//     actual), which is conceptually distinct from Operating Surplus/Deficit
//     (a single period's result) — this was previously omitted even though
//     the source data supports it directly.
//   - Own-Generated Income Ratio — derived from the Budget Monitor's own
//     "Total Own Generated Income" (R157) vs "TOTAL INCOME" (R158) split,
//     addressing funding-dependency/concentration, a standard management-
//     accounting concept. No source target exists for either addition —
//     both are informational/budget-derived, never given an invented
//     external target.
//
// TARGET PROVENANCE CORRECTION (this pass): the original Total
// Revenue/Surplus/Donor Funding targets (R5,250,000 / R300,000 /
// R1,000,000) were leftover pre-existing demo numbers with NO connection to
// the actual budget data users enter — editing a category's budget amount
// never changed the KPI's displayed target, which is inconsistent. Targets
// are now computed LIVE from the same stored budget entries that drive the
// Budget Variance Alerts panel, so Target = the current period's budgeted
// figure, exactly like a real budget-tracking dashboard. See
// FINANCE_KPI_DEFINITIONS for the full provenance record per KPI.
//
// Category names and structure are taken verbatim from [BM] (Budget Monitor)
// — the detailed "BFA Cons. Bud. vs Act. 2026" sheet's own section headers
// (SALES, TRAINING INCOME, DONOR INCOME, OTHER INCOME, SPECIAL PROJECTS) and
// the "Sum. Annual Budget 2026" sheet's own row labels for expenditure
// categories:
//   - "Sales - Commercial Enterprises" (exact label, plain hyphen)
//   - "Donor Funding" (Summary sheet's own label — matches the confirmed
//     KPI's own name "Donor Funding Secured" more closely than the detailed
//     sheet's section header "DONOR INCOME"; the source itself uses both
//     terms inconsistently)
//   - "Overhead & Administration Expenses" (Summary sheet's exact label)
//   - "Cost of Sales - Commercial Enterprises" — an expense category present
//     in the source's own Total Expenditure ([BM] Summary R16, R24).
//
// "Donor Funding Secured" ambiguity: no source document defines "secured" as
// distinct from "received" — the word "Secured" only ever appears as part of
// the pre-existing system KPI's own name, not in any Finance submission.
// This module therefore calculates it as actual Donor Funding received into
// the Budget Monitor (the only definition any source supports), and flags
// this as an assumption requiring Finance confirmation rather than silently
// treating "secured" and "received" as certainly the same thing.
import type { Kpi } from "../types";
import { loadJson, saveJson, saveJsonSilently } from "./storage";

export type FinanceEntryType = "income" | "expense";

export interface FinanceCategoryEntry {
  id: string;
  period: string; // "YYYY-MM"
  type: FinanceEntryType;
  category: string;
  budgetAmount: number;
  actualAmount: number;
}

const ENTRIES_KEY = "buhle_finance_entries_v1";

export const INCOME_CATEGORIES = [
  "Sales - Commercial Enterprises",
  "Training Income",
  "Donor Funding",
  "Other Income",
  "Special Projects Income",
] as const;

// Categories treated as "own generated" for the Own-Generated Income Ratio,
// mirroring [BM]'s own distinction between "Total Own Generated Income"
// (R157: Sales + Training + Other) and Donor/Special Projects funding.
const OWN_GENERATED_CATEGORIES = ["Sales - Commercial Enterprises", "Training Income", "Other Income"];

export const EXPENSE_CATEGORIES = [
  "Cost of Sales - Commercial Enterprises",
  "Training Division Expenses",
  "Farmer Support Division Expenses",
  "Overhead & Administration Expenses",
  "Repairs & Maintenance",
  "Salaries & Wages",
  "General Expenses",
  "Special Projects Expenses",
] as const;

const PERIODS = ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"];

// budget is a flat monthly figure per category for demonstration simplicity;
// actuals vary month to month to show realistic variance/alerts.
const INCOME_BUDGET: Record<string, number> = {
  "Sales - Commercial Enterprises": 400000,
  "Training Income": 950000,
  "Donor Funding": 700000,
  "Other Income": 140000,
  "Special Projects Income": 2500000,
};

const INCOME_ACTUALS: Record<string, number[]> = {
  "Sales - Commercial Enterprises": [380000, 400000, 420000, 360000, 340000, 320000],
  "Training Income": [900000, 920000, 950000, 870000, 830000, 790000],
  "Donor Funding": [1200000, 300000, 1500000, 400000, 900000, 600000],
  "Other Income": [150000, 140000, 160000, 130000, 120000, 110000],
  "Special Projects Income": [2600000, 2550000, 2700000, 2450000, 2300000, 2150000],
};

// Cost of Sales budgeted at ~93% of Sales budget, matching the real Budget
// Monitor's own ratio ([BM] Summary R3 vs R4: 2,381,112 vs 2,220,208 = 93.2%).
const EXPENSE_BUDGET: Record<string, number> = {
  "Cost of Sales - Commercial Enterprises": 375000,
  "Training Division Expenses": 55000,
  "Farmer Support Division Expenses": 30000,
  "Overhead & Administration Expenses": 220000,
  "Repairs & Maintenance": 45000,
  "Salaries & Wages": 1250000,
  "General Expenses": 108000,
  "Special Projects Expenses": 2300000,
};

const EXPENSE_ACTUALS: Record<string, number[]> = {
  "Cost of Sales - Commercial Enterprises": [355000, 375000, 392000, 336000, 318000, 300000],
  "Training Division Expenses": [55000, 58000, 60000, 54000, 52000, 50000],
  "Farmer Support Division Expenses": [30000, 32000, 31000, 29000, 28000, 27000],
  "Overhead & Administration Expenses": [220000, 225000, 230000, 215000, 210000, 205000],
  "Repairs & Maintenance": [45000, 48000, 50000, 44000, 42000, 40000],
  "Salaries & Wages": [1250000, 1260000, 1270000, 1240000, 1230000, 1220000],
  "General Expenses": [110000, 112000, 115000, 108000, 105000, 102000],
  // Sep overspend on Special Projects is the deliberate driver of the
  // September operating deficit shown in the demo dataset.
  "Special Projects Expenses": [2450000, 2350000, 2650000, 2350000, 2200000, 2550000],
};

function buildSeedEntries(): FinanceCategoryEntry[] {
  const entries: FinanceCategoryEntry[] = [];
  let idCounter = 1;
  PERIODS.forEach((period, i) => {
    INCOME_CATEGORIES.forEach((category) => {
      entries.push({
        id: `f${idCounter++}`,
        period,
        type: "income",
        category,
        budgetAmount: INCOME_BUDGET[category],
        actualAmount: INCOME_ACTUALS[category][i],
      });
    });
    EXPENSE_CATEGORIES.forEach((category) => {
      entries.push({
        id: `f${idCounter++}`,
        period,
        type: "expense",
        category,
        budgetAmount: EXPENSE_BUDGET[category],
        actualAmount: EXPENSE_ACTUALS[category][i],
      });
    });
  });
  return entries;
}

const SEED_ENTRIES = buildSeedEntries();

export function loadFinanceEntries(): FinanceCategoryEntry[] {
  const stored = loadJson<FinanceCategoryEntry[]>(ENTRIES_KEY);
  if (stored !== null) return stored;
  saveJsonSilently(ENTRIES_KEY, SEED_ENTRIES);
  return SEED_ENTRIES;
}

export function saveFinanceEntries(entries: FinanceCategoryEntry[]): void {
  saveJson(ENTRIES_KEY, entries);
}

export function resetFinanceEntries(): FinanceCategoryEntry[] {
  saveJson(ENTRIES_KEY, SEED_ENTRIES);
  return SEED_ENTRIES;
}

// --- KPI metadata registry — mirrors hrKpiExtras.ts's KPI_DEFINITIONS ---

export type FinanceThresholdSource = "organisation-source" | "budget-derived" | "implementation-default" | "not-applicable";

export interface FinanceKpiDefinition {
  id: string;
  name: string;
  source: string;
  formula: string;
  frequency: string;
  requiredInputs: string[];
  target: string;
  greenThresholdSource: FinanceThresholdSource;
  amberThresholdSource: FinanceThresholdSource;
  hasConfiguredThreshold: boolean;
  notes: string;
}

export const FINANCE_KPI_DEFINITIONS: FinanceKpiDefinition[] = [
  {
    id: "kpi-revenue", name: "Total Revenue",
    source: "[FQ] Q3 (\"Yes\"); category structure from [BM] main sheet",
    formula: "Σ actual income across 5 categories for the latest period",
    frequency: "Monthly",
    requiredInputs: ["FinanceCategoryEntry (income rows)"],
    target: "Current period's budgeted total income (calculated live from the same entries, not a fixed number)",
    greenThresholdSource: "budget-derived", amberThresholdSource: "implementation-default", hasConfiguredThreshold: true,
    notes: "Previously used a static, disconnected target (R5,250,000) left over from pre-existing demo data — corrected this pass to derive the target live from stored category budgets, so editing a budget amount now correctly changes the target too. Amber band (85% of budget) is my own reasonable extension, not sourced.",
  },
  {
    id: "kpi-surplus", name: "Operating Surplus/Deficit",
    source: "[FQ] Q3 (\"Yes\"); = Total Income − Total Expenditure per [BM] Summary sheet",
    formula: "Σ actual income − Σ actual expense (8 categories) for the latest period",
    frequency: "Monthly",
    requiredInputs: ["FinanceCategoryEntry (all rows)"],
    target: "Current period's budgeted surplus (budgeted income − budgeted expense, calculated live)",
    greenThresholdSource: "budget-derived", amberThresholdSource: "organisation-source", hasConfiguredThreshold: true,
    notes: "Amber threshold fixed at R0 (deficit boundary) — not an arbitrary implementation guess but the natural accounting boundary between surplus and deficit, independent of any specific budget figure.",
  },
  {
    id: "kpi-funding", name: "Donor Funding Secured",
    source: "[FQ] Q3 (\"Yes\"); [BM] Summary sheet \"Donor Funding\" row",
    formula: "Actual Donor Funding category entries for the latest period",
    frequency: "Monthly",
    requiredInputs: ["FinanceCategoryEntry (Donor Funding category)"],
    target: "Current period's budgeted Donor Funding (calculated live)",
    greenThresholdSource: "budget-derived", amberThresholdSource: "implementation-default", hasConfiguredThreshold: true,
    notes: "\"Secured\" vs \"received\" ambiguity unresolved by any source — see file header. Amber band (70% of budget) is my own reasonable extension.",
  },
  {
    id: "kpi-finance-cashflow", name: "Accumulated Cash Flow Position",
    source: "[BM] \"Sum. Annual Budget 2026\" rows 25-28 and \"Graph - Accumulated Cash Flow\" sheet",
    formula: "Cumulative Σ(actual income − actual expense) across all stored periods to date",
    frequency: "Monthly",
    requiredInputs: ["FinanceCategoryEntry (all rows, all periods)"],
    target: "Cumulative budgeted cash flow position to the same period (calculated live)",
    greenThresholdSource: "budget-derived", amberThresholdSource: "implementation-default", hasConfiguredThreshold: true,
    notes: "Distinct from Operating Surplus/Deficit — that is a single period's result; this is the running cumulative position, exactly matching the concept the Budget Monitor itself tracks (its own dedicated accumulated-cash-flow graph). Was not implemented in earlier passes despite the source data supporting it directly.",
  },
  {
    id: "kpi-finance-ownincome", name: "Own-Generated Income Ratio",
    source: "[BM] Summary sheet — \"Total Own Generated Income\" (R157) vs \"TOTAL INCOME\" (R158)",
    formula: "(Sales + Training Income + Other Income) ÷ Total Income × 100",
    frequency: "Monthly",
    requiredInputs: ["FinanceCategoryEntry (income rows)"],
    target: "Not configured — no source target for funding-dependency ratios",
    greenThresholdSource: "not-applicable", amberThresholdSource: "not-applicable", hasConfiguredThreshold: false,
    notes: "Informational only. Addresses funding-concentration/donor-dependency — the complement (100 − this ratio) is effectively donor/grant dependency. No RAG invented since no source or standard gives a target.",
  },
];

// --- Calculations -----------------------------------------------------

export interface MonthlyTotal {
  period: string;
  income: number;
  expense: number;
  surplus: number;
  donorFunding: number;
  budgetIncome: number;
  budgetExpense: number;
  budgetSurplus: number;
  budgetDonorFunding: number;
  ownGeneratedIncome: number;
  accumulatedActual: number; // running cumulative surplus/deficit, this period inclusive
  accumulatedBudget: number; // running cumulative budgeted surplus/deficit, this period inclusive
}

export function computeMonthlyTotals(entries: FinanceCategoryEntry[]): MonthlyTotal[] {
  const periods = Array.from(new Set(entries.map((e) => e.period))).sort();
  let runningActual = 0;
  let runningBudget = 0;
  return periods.map((period) => {
    const rows = entries.filter((e) => e.period === period);
    const incomeRows = rows.filter((e) => e.type === "income");
    const expenseRows = rows.filter((e) => e.type === "expense");
    const income = incomeRows.reduce((sum, e) => sum + e.actualAmount, 0);
    const expense = expenseRows.reduce((sum, e) => sum + e.actualAmount, 0);
    const budgetIncome = incomeRows.reduce((sum, e) => sum + e.budgetAmount, 0);
    const budgetExpense = expenseRows.reduce((sum, e) => sum + e.budgetAmount, 0);
    const donorFunding = incomeRows.filter((e) => e.category === "Donor Funding").reduce((sum, e) => sum + e.actualAmount, 0);
    const budgetDonorFunding = incomeRows.filter((e) => e.category === "Donor Funding").reduce((sum, e) => sum + e.budgetAmount, 0);
    const ownGeneratedIncome = incomeRows.filter((e) => OWN_GENERATED_CATEGORIES.includes(e.category)).reduce((sum, e) => sum + e.actualAmount, 0);
    const surplus = income - expense;
    const budgetSurplus = budgetIncome - budgetExpense;
    runningActual += surplus;
    runningBudget += budgetSurplus;
    return {
      period, income, expense, surplus, donorFunding,
      budgetIncome, budgetExpense, budgetSurplus, budgetDonorFunding, ownGeneratedIncome,
      accumulatedActual: runningActual, accumulatedBudget: runningBudget,
    };
  });
}

export interface BudgetVariance {
  period: string;
  type: FinanceEntryType;
  category: string;
  budgetAmount: number;
  actualAmount: number;
  varianceAmount: number; // actual - budget
  variancePct: number;
}

/** Flags the two early-warning triggers from [FQ] Q4: income below budget,
 * expenses above budget — for the most recent period only. */
export function computeBudgetVariances(entries: FinanceCategoryEntry[], period: string): BudgetVariance[] {
  return entries
    .filter((e) => e.period === period)
    .map((e) => {
      const varianceAmount = e.actualAmount - e.budgetAmount;
      const variancePct = e.budgetAmount !== 0 ? (varianceAmount / e.budgetAmount) * 100 : 0;
      return { period: e.period, type: e.type, category: e.category, budgetAmount: e.budgetAmount, actualAmount: e.actualAmount, varianceAmount, variancePct };
    })
    .filter((v) => (v.type === "income" && v.varianceAmount < 0) || (v.type === "expense" && v.varianceAmount > 0))
    .sort((a, b) => Math.abs(b.varianceAmount) - Math.abs(a.varianceAmount));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function safeDiv(n: number, d: number): number {
  return d !== 0 ? n / d : 0;
}

export function computeOwnGeneratedIncomeRatio(totals: MonthlyTotal[]) {
  const latest = totals[totals.length - 1];
  if (!latest) return { ratio: 0, period: "" };
  return { ratio: round2(safeDiv(latest.ownGeneratedIncome, latest.income) * 100), period: latest.period };
}

/** Merges live-calculated Finance KPI values into an existing KPI array, and
 * appends 2 new KPI cards (Accumulated Cash Flow Position — RAG-enabled;
 * Own-Generated Income Ratio is Tier-B/informational, exposed via
 * computeOwnGeneratedIncomeRatio for the Finance page to render directly).
 * Every other KPI passes through unchanged. */
export function buildLiveFinanceKpis(baseKpis: Kpi[]): Kpi[] {
  const entries = loadFinanceEntries();
  const totals = computeMonthlyTotals(entries);
  // No entries yet: the Cash Flow KPI is still defined (so its target can be set),
  // with no figures, and is left out of the dashboard until data exists.
  if (totals.length === 0) {
    return [...baseKpis, {
      id: "kpi-finance-cashflow", name: "Accumulated Cash Flow Position", department: "Finance", unit: "currency",
      currentValue: 0, previousValue: 0, target: 0, greenThreshold: 0, amberThreshold: 0, history: [],
      measurementFrequency: "monthly", owner: "CFO", insight: "No figures have been entered yet.",
    }];
  }

  const latest = totals[totals.length - 1];
  const prev = totals.length > 1 ? totals[totals.length - 2] : latest;
  const variances = computeBudgetVariances(entries, latest.period);
  const worst = variances[0];

  const updated = baseKpis.map((kpi) => {
    if (kpi.id === "kpi-revenue") {
      return {
        ...kpi,
        currentValue: latest.income,
        previousValue: prev.income,
        target: latest.budgetIncome,
        greenThreshold: latest.budgetIncome,
        amberThreshold: round2(latest.budgetIncome * 0.85),
        history: totals.map((t) => ({ period: t.period, value: t.income })),
        insight: `Calculated from ${totals.length} months of category-level income entries. ${latest.period} total income R${latest.income.toLocaleString("en-ZA")} vs budgeted R${latest.budgetIncome.toLocaleString("en-ZA")} (target is calculated live from the current budget, not fixed).`,
      };
    }
    if (kpi.id === "kpi-surplus") {
      const overspendNote = worst && worst.type === "expense"
        ? ` ${worst.category} exceeded budget by R${Math.abs(worst.varianceAmount).toLocaleString("en-ZA")}, the largest variance this period.`
        : "";
      return {
        ...kpi,
        currentValue: latest.surplus,
        previousValue: prev.surplus,
        target: latest.budgetSurplus,
        greenThreshold: latest.budgetSurplus,
        amberThreshold: 0,
        history: totals.map((t) => ({ period: t.period, value: t.surplus })),
        insight: `${latest.period} income (R${latest.income.toLocaleString("en-ZA")}) minus expenses across all 8 categories (R${latest.expense.toLocaleString("en-ZA")}) vs budgeted surplus R${latest.budgetSurplus.toLocaleString("en-ZA")}.${overspendNote}`,
      };
    }
    if (kpi.id === "kpi-funding") {
      return {
        ...kpi,
        currentValue: latest.donorFunding,
        previousValue: prev.donorFunding,
        target: latest.budgetDonorFunding,
        greenThreshold: latest.budgetDonorFunding,
        amberThreshold: round2(latest.budgetDonorFunding * 0.7),
        history: totals.map((t) => ({ period: t.period, value: t.donorFunding })),
        insight: `No source distinguishes "secured" from "received" — this is Donor Funding actually received. ${latest.period}: R${latest.donorFunding.toLocaleString("en-ZA")} vs budgeted R${latest.budgetDonorFunding.toLocaleString("en-ZA")}.`,
      };
    }
    return kpi;
  });

  const prevAccumulatedActual = totals.length > 1 ? prev.accumulatedActual : latest.accumulatedActual;
  const cashFlowKpi: Kpi = {
    id: "kpi-finance-cashflow",
    name: "Accumulated Cash Flow Position",
    department: "Finance",
    unit: "currency",
    currentValue: latest.accumulatedActual,
    previousValue: prevAccumulatedActual,
    target: latest.accumulatedBudget,
    greenThreshold: latest.accumulatedBudget,
    amberThreshold: round2(latest.accumulatedBudget - Math.abs(latest.accumulatedBudget) * 0.15),
    history: totals.map((t) => ({ period: t.period, value: t.accumulatedActual })),
    measurementFrequency: "monthly",
    owner: "CFO",
    insight: `Cumulative actual income minus expenses across all ${totals.length} stored months = R${latest.accumulatedActual.toLocaleString("en-ZA")}, vs cumulative budgeted position R${latest.accumulatedBudget.toLocaleString("en-ZA")}. Matches [BM]'s own "Accumulated Cash Flow" concept — distinct from the single-period Operating Surplus/Deficit above.`,
  };

  return [...updated, cashFlowKpi];
}

export function resetFinanceData(): void {
  resetFinanceEntries();
}
