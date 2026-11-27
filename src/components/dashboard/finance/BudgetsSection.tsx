import { departmentDisplayName } from "../../../data/masterData";
import { SectionPanel } from "../SectionPanel";
import { previewFinanceStatus } from "../../../data/financeEngine";
import {
  FinEmptyRow,
  FinFieldset,
  FinNumberField,
  FinSelectField,
  FinTextArea,
  FinTextField,
} from "./FinanceFields";
import { EditableRegister } from "../EditableRegister";
import { ReadOnlyField, type SummaryColumn } from "../RecordBlock";
import { formatTimestamp } from "../../../data/format";
import {
  FinanceDataQualityNote,
  FinanceNotApplicableToggle,
  FinanceSourceTag,
  FinanceWarningPreview,
  LineReadout,
  Readout,
} from "./FinanceSectionChrome";
import type { Department, Kpi } from "../../../types";
import type { BudgetLine, BudgetStatus, FinanceBudgetData, FinanceConfig, FinanceReport } from "../../../types/finance";
import { FINANCE_KPI_IDS, calculateBudgets, formatCurrency } from "../../../data/financeEngine";
import { blankBudgetLine } from "../../../data/financeSeed";

const STATUSES: BudgetStatus[] = ["Approved", "Revised", "Pending Revision"];

/**
 * Section 12 & 13 - Budgets.
 *
 * Line-item budget monitoring with the workbook's own arithmetic preserved
 * (Section 13). The one judgement call the specification hands to Finance -
 * whether committed spend eats into remaining budget - is surfaced as an
 * explicit, recorded toggle on this section rather than being decided in code,
 * because the two conventions produce materially different warnings.
 */
export function BudgetsSection({
  report,
  data,
  onChange,
  kpis,
  config,
  departmentOptions,
}: {
  report: FinanceReport;
  data: FinanceBudgetData;
  onChange: (data: FinanceBudgetData) => void;
  kpis: Kpi[];
  config: FinanceConfig;
  departmentOptions: readonly Department[];
}) {
  const summary = calculateBudgets(data);

  const kpi = (id: string) => kpis.find((k) => k.id === id);

  const money = (value: number | null) => (value === null ? "-" : formatCurrency(value, config.currencySymbol));

  const columns: SummaryColumn<BudgetLine>[] = [
    { key: "budgetId", label: "Budget ID", render: (row) => row.budgetId || "-" },
    { key: "budgetLine", label: "Budget line", render: (row) => row.budgetLine || row.category || "-" },
    { key: "department", label: "Department", render: (row) => departmentDisplayName(row.department) || "-" },
    { key: "status", label: "Status", render: (row) => row.status || "-" },
    { key: "approvedBudget", label: "Approved", render: (row) => money(row.approvedBudget) },
    { key: "actualExpenditure", label: "Actual", render: (row) => money(row.actualExpenditure) },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <FinanceSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />

      <FinanceNotApplicableToggle
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Budget monitoring"
      />

      {data.notApplicable ? (
        <FinEmptyRow text="Budgets marked Not Applicable. No budget KPI will be derived and submission will not be blocked." />
      ) : (
        <>
          <SectionPanel
  previewStatus={previewFinanceStatus}
  items={[
              {
                kpi: kpi(FINANCE_KPI_IDS.budgetUtilisation),
                value: summary?.utilisationPct ?? null,
                emptyNote: "No budget lines supplied yet.",
                label: "Budget utilisation",
              },
              {
                kpi: kpi(FINANCE_KPI_IDS.budgetRemaining),
                value: summary?.lowestRemaining?.remaining ?? null,
                emptyNote: "No budget line has a remaining balance yet.",
                label: "Tightest remaining budget line",
              },
            ]}
  preview={(items) => <FinanceWarningPreview
            currencySymbol={config.currencySymbol}
            items={items}
          />}
  figures={<>
{summary && (
            <FinFieldset title="Budget totals (calculated)">
              <Readout label="Total budget in force" value={formatCurrency(summary.totalBudget, config.currencySymbol)} />
              <Readout label="Total actual expenditure" value={formatCurrency(summary.totalActual, config.currencySymbol)} />
              <Readout label="Total committed" value={formatCurrency(summary.totalCommitted, config.currencySymbol)} />
              <Readout label="Total remaining" value={formatCurrency(summary.totalRemaining, config.currencySymbol)} />
              <Readout
                label="Portfolio utilisation"
                value={summary.utilisationPct === null ? "Not derivable" : `${summary.utilisationPct.toFixed(1)}%`}
              />
              <Readout
                label="Tightest remaining line"
                value={
                  summary.lowestRemaining
                    ? `${summary.lowestRemaining.label}: ${formatCurrency(summary.lowestRemaining.remaining, config.currencySymbol)}`
                    : "No line has a remaining balance yet"
                }
              />
            </FinFieldset>
          )}
</>}
/>

<FinFieldset
            title="Remaining budget calculation"
            description="Section 13 requires the workbook's approved method to be preserved, not replaced."
          >
            <div className="col-span-full">
              <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-white px-3 py-2">
                <input
                  type="checkbox"
                  checked={data.committedCountsAgainstBudget}
                  onChange={(e) => onChange({ ...data, committedCountsAgainstBudget: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-ink/20 accent-ink"
                />
                <span>
                  <span className="text-xs font-semibold text-ink-soft/70">
                    Committed expenditure reduces remaining budget
                  </span>
                  <span className="block text-[11px] text-ink-soft/45">
                    On: remaining = budget - actual - committed. Off: remaining = budget - actual, with
                    committed reported alongside. This must match the Budget Monitor workbook - Finance has not
                    confirmed its convention yet, so this is recorded as an explicit decision.
                  </span>
                </span>
              </label>
            </div>
          </FinFieldset>

{(summary?.overspentLines.length ?? 0) > 0 && (
            <FinanceDataQualityNote
              state={`${summary!.overspentLines.length} budget line(s) overspent`}
              detail={summary!.overspentLines.map((l) => l.label).join(", ") + ". A portfolio-level percentage can look acceptable while a single line has already exceeded its budget."}
            />
          )}

<EditableRegister<BudgetLine>
            title="Budget lines"
            description="One row per budget line, as structured in the Budget Monitor workbook."
            addLabel="Add budget line"
            rows={data.lines}
            onChange={(lines) => onChange({ ...data, lines })}
            blank={() => blankBudgetLine()}
            columns={columns}
            nameFor={(row) => `budget line "${row.budgetLine || row.budgetId || "untitled"}"`}
            searchKeys={["budgetId", "budgetLine", "category", "project", "funder", "notes"]}
            searchLabel="Search budget lines"
            statusKey="status"
            statuses={STATUSES}
            ownerKey="department"
            owners={departmentOptions}
            dateKey="period"
            extraFields={[{ key: "department", label: "Department", options: departmentOptions }]}
            validate={(draft, others) => {
              const issues: string[] = [];
              const blank = (value: string | null | undefined) => value === null || value === undefined || String(value).trim() === "";
              if (blank(draft.budgetId)) issues.push("Budget ID is required.");
              if (blank(draft.budgetLine) && blank(draft.category) && blank(draft.costCentre)) {
                issues.push("Budget line description is required.");
              }
              if (draft.approvedBudget === null && draft.revisedBudget === null) {
                issues.push("Approved or revised budget is required.");
              }
              if (draft.actualExpenditure === null) issues.push("Actual expenditure is required.");
              if (!blank(draft.budgetId) && others.some((r) => r.budgetId.trim().toLowerCase() === draft.budgetId.trim().toLowerCase())) {
                issues.push(`Duplicate budget ID "${draft.budgetId}".`);
              }
              if (draft.approvedBudget !== null && draft.actualExpenditure !== null && draft.approvedBudget >= 0 && draft.actualExpenditure > draft.approvedBudget) {
                issues.push("Actual expenditure is above the approved budget - record a revised budget if this was authorised.");
              }
              return issues;
            }}
            editFields={(source, patch) => (
              <>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Budget identity</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinTextField label="Budget ID" value={source.budgetId} onChange={(budgetId) => patch({ budgetId })} required />
                    <FinTextField label="Financial year" value={source.financialYear} onChange={(financialYear) => patch({ financialYear })} hint="e.g. 2026/27. Keeps two years in one export apart." />
                    <FinTextField label="Period" value={source.period} onChange={(period) => patch({ period })} hint="Blank means the reporting period of this submission." />
                    <FinTextField label="Budget line" value={source.budgetLine} onChange={(budgetLine) => patch({ budgetLine })} required />
                    <FinTextField label="Category" value={source.category} onChange={(category) => patch({ category })} />
                    <FinSelectField label="Department" value={source.department} options={departmentOptions} onChange={(department) => patch({ department })} />
                    <FinTextField label="Cost centre" value={source.costCentre} onChange={(costCentre) => patch({ costCentre })} />
                    <FinTextField label="Project" value={source.project} onChange={(project) => patch({ project })} />
                    <FinTextField label="Funder" value={source.funder} onChange={(funder) => patch({ funder })} />
                    <FinSelectField label="Status" value={source.status} options={STATUSES} onChange={(status) => patch({ status })} placeholder="Not stated" />
                  </div>
                </div>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Figures</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinNumberField label="Approved budget" value={source.approvedBudget} onChange={(approvedBudget) => patch({ approvedBudget })} prefix={config.currencySymbol} />
                    <FinNumberField label="Revised budget" value={source.revisedBudget} onChange={(revisedBudget) => patch({ revisedBudget })} prefix={config.currencySymbol} hint="Takes precedence over the approved figure." />
                    <FinNumberField label="Actual expenditure" value={source.actualExpenditure} onChange={(actualExpenditure) => patch({ actualExpenditure })} prefix={config.currencySymbol} required />
                    <FinNumberField label="Committed expenditure" value={source.committedExpenditure} onChange={(committedExpenditure) => patch({ committedExpenditure })} prefix={config.currencySymbol} hint="Purchase orders and contracts signed but not yet invoiced." />
                    <FinNumberField label="Forecast expenditure" value={source.forecastExpenditure} onChange={(forecastExpenditure) => patch({ forecastExpenditure })} prefix={config.currencySymbol} />
                    <FinTextField label="Notes" value={source.notes} onChange={(notes) => patch({ notes })} />
                  </div>
                </div>
              </>
            )}
            readOnly={(source) => (
              <>
                <ReadOnlyField label="Financial year" value={source.financialYear || "-" } />
                <ReadOnlyField label="Period" value={source.period || "-" } />
                <ReadOnlyField label="Category" value={source.category || "-" } />
                <ReadOnlyField label="Department" value={departmentDisplayName(source.department) || "-"} />
                <ReadOnlyField label="Cost centre" value={source.costCentre || "-" } />
                <ReadOnlyField label="Project" value={source.project || "-" } />
                <ReadOnlyField label="Funder" value={source.funder || "-" } />
                <ReadOnlyField label="Approved budget" value={money(source.approvedBudget)} />
                <ReadOnlyField label="Revised budget" value={money(source.revisedBudget)} />
                <ReadOnlyField label="Actual expenditure" value={money(source.actualExpenditure)} />
                <ReadOnlyField label="Committed expenditure" value={money(source.committedExpenditure)} />
                <ReadOnlyField label="Forecast expenditure" value={money(source.forecastExpenditure)} />
                <ReadOnlyField label="Notes" value={source.notes || "-"} />
              </>
            )}
            derived={(source) => {
              const derived = calculateBudgets({ ...data, lines: [source] })?.lines[0];
              return (
                <div className="sm:col-span-3">
                  <LineReadout
                    label="Derived"
                    text={
                      !derived || derived.remaining === null
                        ? "Budget and actual are both needed to derive remaining budget."
                        : `Remaining ${money(derived.remaining)}, utilisation ${derived.utilisationPct === null ? "not derivable" : `${derived.utilisationPct.toFixed(1)}%`}, variance ${money(derived.variance)}${derived.overspent ? " - OVERSPENT" : ""}.`
                    }
                  />
                </div>
              );
            }}
          />

<FinFieldset title="Section commentary">
            <div className="col-span-full">
              <FinTextArea
                label="Budget commentary"
                rows={3}
                value={data.commentary}
                onChange={(commentary) => onChange({ ...data, commentary })}
                placeholder="Budget revisions, lines approaching their limit, overspends and their causes."
              />
            </div>
          </FinFieldset>
        </>
      )}
    </div>
  );
}