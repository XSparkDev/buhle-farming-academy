/**
 * CSV column definitions for the nine Finance registers.
 *
 * The Budget Monitor workbook importer is a separate, wider shape. These specs
 * cover the flat registers a Finance manager edits by hand, and share the same
 * wizard, template and export as every other department.
 *
 * A category is never guessed. An imported category label is matched against
 * the approved Finance configuration and rejected with that list if it is not
 * one of them, so a typo cannot quietly reclassify income or expenditure.
 */
import type {
  BudgetLine,
  CreditorRecord,
  DebtorRecord,
  ExpenseLine,
  FinanceConfig,
  RevenueLine,
} from "../types/finance";
import type { Department } from "../types";
import { coerceCsvRow, type CsvRegisterSpec } from "./csvRegister";

export const FINANCE_DEPARTMENTS: Department[] = [
  "Executive",
  "Finance",
  "Operations",
  "Commercial Farming",
  "Human Resources",
  "Marketing",
  "Academy",
  "Alumni",
  "Business Development",
];

const STATUSES = ["Open", "Partially Paid", "Paid", "Disputed", "Written Off"] as const;
const BUDGET_STATUSES = ["Approved", "Revised", "Pending Revision"] as const;
const COST_TYPES = ["Direct", "Indirect"] as const;

const numberField = (key: string, label: string, aliases: string[] = []) => ({
  key,
  label,
  aliases,
  type: "number" as const,
  example: "0",
});

export function revenueCsvSpec(config: FinanceConfig): CsvRegisterSpec<RevenueLine> {
  const categories = config.revenueCategories.map((c) => c.label);
  const fields = [
    { key: "category", label: "Category", aliases: ["Revenue category"], required: true, values: categories, example: categories[0] },
    { key: "description", label: "Description", aliases: ["Line description"] },
    { key: "counterparty", label: "Customer or funder", aliases: ["Counterparty", "Funder", "Customer"] },
    { key: "costCentre", label: "Cost centre" },
    ...["project", "programme"].map((key) => ({ key, label: key === "project" ? "Project" : "Programme" })),
    numberField("budget", "Budget"),
    numberField("actual", "Actual"),
    numberField("previousPeriod", "Previous period"),
    numberField("ytdBudget", "YTD budget", ["Year to date budget"]),
    numberField("ytdActual", "YTD actual", ["Year to date actual"]),
    { key: "isTransfer", label: "Internal transfer", aliases: ["Transfer"], type: "boolean" as const, example: "No" },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "finance-revenue",
    label: "Revenue lines",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      const category = config.revenueCategories.find((c) => c.label === data.category);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          categoryId: category?.id ?? "",
          description: String(data.description ?? ""),
          counterparty: String(data.counterparty ?? ""),
          costCentre: String(data.costCentre ?? ""),
          project: String(data.project ?? ""),
          programme: String(data.programme ?? ""),
          budget: (data.budget as number | null) ?? null,
          actual: (data.actual as number | null) ?? null,
          previousPeriod: (data.previousPeriod as number | null) ?? null,
          ytdBudget: (data.ytdBudget as number | null) ?? null,
          ytdActual: (data.ytdActual as number | null) ?? null,
          isTransfer: data.isTransfer === true,
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        category: config.revenueCategories.find((c) => c.id === record.categoryId)?.label ?? record.categoryId,
        description: record.description,
        counterparty: record.counterparty,
        costCentre: record.costCentre,
        project: record.project,
        programme: record.programme,
        budget: record.budget,
        actual: record.actual,
        previousPeriod: record.previousPeriod,
        ytdBudget: record.ytdBudget,
        ytdActual: record.ytdActual,
        isTransfer: record.isTransfer ? "Yes" : "No",
        notes: record.notes,
      };
    },
  };
}

export function expenseCsvSpec(config: FinanceConfig): CsvRegisterSpec<ExpenseLine> {
  const categories = config.expenseCategories;
  const fields = [
    { key: "category", label: "Category", aliases: ["Expense category"], required: true, values: categories, example: categories[0] },
    { key: "costType", label: "Cost type", aliases: ["Cost Type"], values: COST_TYPES, example: "Direct" },
    { key: "description", label: "Description", aliases: ["Line description"] },
    { key: "costCentre", label: "Cost centre" },
    { key: "department", label: "Department", values: FINANCE_DEPARTMENTS },
    { key: "project", label: "Project" },
    numberField("budget", "Budget"),
    numberField("actual", "Actual"),
    numberField("previousPeriod", "Previous period"),
    { key: "isTransfer", label: "Internal transfer", aliases: ["Transfer"], type: "boolean" as const, example: "No" },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "finance-expenses",
    label: "Operating expenses",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          categoryId: config.expenseCategories.find((c) => c === data.category) ?? String(data.category ?? ""),
          costType: (data.costType ?? "") as ExpenseLine["costType"],
          description: String(data.description ?? ""),
          costCentre: String(data.costCentre ?? ""),
          department: (data.department ?? "") as Department | "",
          project: String(data.project ?? ""),
          budget: (data.budget as number | null) ?? null,
          actual: (data.actual as number | null) ?? null,
          previousPeriod: (data.previousPeriod as number | null) ?? null,
          isTransfer: data.isTransfer === true,
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        category: record.categoryId,
        costType: record.costType,
        description: record.description,
        costCentre: record.costCentre,
        department: record.department,
        project: record.project,
        budget: record.budget,
        actual: record.actual,
        previousPeriod: record.previousPeriod,
        isTransfer: record.isTransfer ? "Yes" : "No",
        notes: record.notes,
      };
    },
  };
}

export function budgetCsvSpec(): CsvRegisterSpec<BudgetLine> {
  const fields = [
    { key: "budgetId", label: "Budget ID", aliases: ["Reference"], required: true },
    { key: "financialYear", label: "Financial year", aliases: ["Year"], required: true, example: "2026/27" },
    { key: "period", label: "Period", example: "2026-09" },
    { key: "budgetLine", label: "Budget line", aliases: ["Line"], required: true },
    { key: "category", label: "Category" },
    { key: "department", label: "Department", values: FINANCE_DEPARTMENTS },
    { key: "costCentre", label: "Cost centre" },
    { key: "project", label: "Project" },
    { key: "funder", label: "Funder" },
    numberField("approvedBudget", "Approved budget"),
    numberField("revisedBudget", "Revised budget"),
    numberField("actualExpenditure", "Actual expenditure"),
    numberField("committedExpenditure", "Committed expenditure"),
    numberField("forecastExpenditure", "Forecast expenditure"),
    { key: "status", label: "Status", values: BUDGET_STATUSES, example: "Approved" },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "finance-budgets",
    label: "Budget lines",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          budgetId: String(data.budgetId ?? ""),
          financialYear: String(data.financialYear ?? ""),
          period: String(data.period ?? ""),
          budgetLine: String(data.budgetLine ?? ""),
          category: String(data.category ?? ""),
          department: (data.department ?? "") as Department | "",
          costCentre: String(data.costCentre ?? ""),
          project: String(data.project ?? ""),
          funder: String(data.funder ?? ""),
          approvedBudget: (data.approvedBudget as number | null) ?? null,
          revisedBudget: (data.revisedBudget as number | null) ?? null,
          actualExpenditure: (data.actualExpenditure as number | null) ?? null,
          committedExpenditure: (data.committedExpenditure as number | null) ?? null,
          forecastExpenditure: (data.forecastExpenditure as number | null) ?? null,
          status: (data.status ?? "") as BudgetLine["status"],
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        budgetId: record.budgetId,
        financialYear: record.financialYear,
        period: record.period,
        budgetLine: record.budgetLine,
        category: record.category,
        department: record.department,
        costCentre: record.costCentre,
        project: record.project,
        funder: record.funder,
        approvedBudget: record.approvedBudget,
        revisedBudget: record.revisedBudget,
        actualExpenditure: record.actualExpenditure,
        committedExpenditure: record.committedExpenditure,
        forecastExpenditure: record.forecastExpenditure,
        status: record.status,
        notes: record.notes,
      };
    },
  };
}

export function debtorCsvSpec(): CsvRegisterSpec<DebtorRecord> {
  const fields = [
    { key: "customer", label: "Customer", required: true },
    { key: "invoiceNumber", label: "Invoice number", aliases: ["Invoice"], required: true },
    { key: "invoiceDate", label: "Invoice date", aliases: ["Date"], required: true, type: "date" as const, example: "2026-09-01" },
    { key: "dueDate", label: "Due date", required: true, type: "date" as const, example: "2026-09-30" },
    { key: "description", label: "Description" },
    { key: "department", label: "Department", values: FINANCE_DEPARTMENTS },
    { key: "project", label: "Project" },
    numberField("invoiceAmount", "Invoice amount"),
    numberField("amountReceived", "Amount received"),
    numberField("previousPeriodOutstanding", "Previous period outstanding"),
    { key: "status", label: "Status", values: STATUSES, example: "Open" },
    { key: "responsibleOwner", label: "Responsible owner", aliases: ["Owner"] },
    { key: "followUpDate", label: "Follow-up date", type: "date" as const },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "finance-debtors",
    label: "Debtor invoices",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      if (data.dueDate && data.invoiceDate && String(data.dueDate) < String(data.invoiceDate)) {
        issues.push({ field: "Due date", message: "Due date is before the invoice date" });
      }
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          customer: String(data.customer ?? ""),
          invoiceNumber: String(data.invoiceNumber ?? ""),
          invoiceDate: String(data.invoiceDate ?? ""),
          dueDate: String(data.dueDate ?? ""),
          description: String(data.description ?? ""),
          department: (data.department ?? "") as Department | "",
          project: String(data.project ?? ""),
          invoiceAmount: (data.invoiceAmount as number | null) ?? null,
          amountReceived: (data.amountReceived as number | null) ?? null,
          previousPeriodOutstanding: (data.previousPeriodOutstanding as number | null) ?? null,
          status: (data.status ?? "") as DebtorRecord["status"],
          responsibleOwner: String(data.responsibleOwner ?? ""),
          followUpDate: String(data.followUpDate ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        customer: record.customer,
        invoiceNumber: record.invoiceNumber,
        invoiceDate: record.invoiceDate,
        dueDate: record.dueDate,
        description: record.description,
        department: record.department,
        project: record.project,
        invoiceAmount: record.invoiceAmount,
        amountReceived: record.amountReceived,
        previousPeriodOutstanding: record.previousPeriodOutstanding,
        status: record.status,
        responsibleOwner: record.responsibleOwner,
        followUpDate: record.followUpDate,
        notes: record.notes,
      };
    },
  };
}

export function creditorCsvSpec(): CsvRegisterSpec<CreditorRecord> {
  const fields = [
    { key: "supplier", label: "Supplier", required: true },
    { key: "invoiceNumber", label: "Invoice number", aliases: ["Invoice"], required: true },
    { key: "invoiceDate", label: "Invoice date", aliases: ["Date"], required: true, type: "date" as const, example: "2026-09-01" },
    { key: "dueDate", label: "Due date", required: true, type: "date" as const, example: "2026-09-30" },
    { key: "department", label: "Department", values: FINANCE_DEPARTMENTS },
    { key: "costCentre", label: "Cost centre" },
    { key: "project", label: "Project" },
    numberField("invoiceAmount", "Invoice amount"),
    numberField("amountPaid", "Amount paid"),
    numberField("previousPeriodOutstanding", "Previous period outstanding"),
    { key: "status", label: "Status", values: STATUSES, example: "Open" },
    { key: "paymentDate", label: "Payment date", type: "date" as const },
    { key: "responsibleOwner", label: "Responsible owner", aliases: ["Owner"] },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "finance-creditors",
    label: "Creditor invoices",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      if (data.dueDate && data.invoiceDate && String(data.dueDate) < String(data.invoiceDate)) {
        issues.push({ field: "Due date", message: "Due date is before the invoice date" });
      }
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          supplier: String(data.supplier ?? ""),
          invoiceNumber: String(data.invoiceNumber ?? ""),
          invoiceDate: String(data.invoiceDate ?? ""),
          dueDate: String(data.dueDate ?? ""),
          department: (data.department ?? "") as Department | "",
          costCentre: String(data.costCentre ?? ""),
          project: String(data.project ?? ""),
          invoiceAmount: (data.invoiceAmount as number | null) ?? null,
          amountPaid: (data.amountPaid as number | null) ?? null,
          previousPeriodOutstanding: (data.previousPeriodOutstanding as number | null) ?? null,
          status: (data.status ?? "") as CreditorRecord["status"],
          paymentDate: String(data.paymentDate ?? ""),
          responsibleOwner: String(data.responsibleOwner ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        supplier: record.supplier,
        invoiceNumber: record.invoiceNumber,
        invoiceDate: record.invoiceDate,
        dueDate: record.dueDate,
        department: record.department,
        costCentre: record.costCentre,
        project: record.project,
        invoiceAmount: record.invoiceAmount,
        amountPaid: record.amountPaid,
        previousPeriodOutstanding: record.previousPeriodOutstanding,
        status: record.status,
        paymentDate: record.paymentDate,
        responsibleOwner: record.responsibleOwner,
        notes: record.notes,
      };
    },
  };
}
