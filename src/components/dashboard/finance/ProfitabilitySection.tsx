import { departmentDisplayName } from "../../../data/masterData";
import { SectionPanel } from "../SectionPanel";
import { previewFinanceStatus } from "../../../data/financeEngine";
import {
  FinCheckbox,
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
import type {
  ExpenseLine,
  FinanceConfig,
  FinanceProfitabilityData,
  FinanceRevenueData,
  FinanceReport,
} from "../../../types/finance";
import { FINANCE_KPI_IDS, calculateProfitability, formatCurrency } from "../../../data/financeEngine";
import { blankExpenseLine } from "../../../data/financeSeed";

/**
 * Section 21 - Profitability.
 *
 * Only expenses are captured here. Revenue comes from the Revenue section, and
 * the surplus is computed once, here, on the Finance-approved core-operations
 * basis with internal transfers excluded. No other screen derives its own
 * version of this number (Section 39).
 */
export function ProfitabilitySection({
  report,
  data,
  revenue,
  onChange,
  kpis,
  config,
  departmentOptions,
}: {
  report: FinanceReport;
  data: FinanceProfitabilityData;
  revenue: FinanceRevenueData;
  onChange: (data: FinanceProfitabilityData) => void;
  kpis: Kpi[];
  config: FinanceConfig;
  departmentOptions: readonly Department[];
}) {
  const summary = calculateProfitability(revenue, data);

  const kpi = (id: string) => kpis.find((k) => k.id === id);

  const money = (value: number | null) => (value === null ? "-" : formatCurrency(value, config.currencySymbol));
  const categoryName = (id: string) => config.expenseCategories.find((c) => c === id) ?? "-";

  const columns: SummaryColumn<ExpenseLine>[] = [
    { key: "description", label: "Description", render: (row) => row.description || "New expense line" },
    { key: "category", label: "Category", render: (row) => categoryName(row.categoryId) },
    { key: "costType", label: "Cost type", render: (row) => row.costType || "Overhead" },
    { key: "department", label: "Department", render: (row) => departmentDisplayName(row.department) || "-" },
    { key: "budget", label: "Budget", render: (row) => money(row.budget) },
    { key: "actual", label: "Actual", render: (row) => money(row.actual) },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <FinanceSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />

      <FinanceNotApplicableToggle
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Profitability reporting"
      />

      {data.notApplicable ? (
        <FinEmptyRow text="Profitability marked Not Applicable. No surplus KPI will be derived and submission will not be blocked." />
      ) : (
        <>
          <SectionPanel
  previewStatus={previewFinanceStatus}
  items={[
              {
                kpi: kpi(FINANCE_KPI_IDS.operatingSurplus),
                value: summary?.operatingSurplus ?? null,
                emptyNote: "Revenue and expense figures are both needed before a surplus exists.",
                label: "Operating surplus / (deficit)",
              },
              {
                kpi: kpi(FINANCE_KPI_IDS.operatingMargin),
                value: summary?.operatingMarginPct ?? null,
                emptyNote: "Revenue and expense figures are both needed before a margin exists.",
                label: "Operating margin",
              },
            ]}
  preview={(items) => <FinanceWarningPreview
            currencySymbol={config.currencySymbol}
            items={items}
          />}
  figures={<>
{summary && (
            <FinFieldset
              title="Operating result (calculated)"
              description="Core operations view. Internal transfers are excluded and reported separately."
            >
              <Readout label="Operating revenue" value={formatCurrency(summary.revenue, config.currencySymbol)} />
              <Readout label="Operating expenditure" value={formatCurrency(summary.operatingExpenses, config.currencySymbol)} />
              <Readout
                label="Operating surplus / (deficit)"
                value={formatCurrency(summary.operatingSurplus, config.currencySymbol)}
              />
              <Readout
                label="Operating margin"
                value={summary.operatingMarginPct === null ? "Not derivable" : `${summary.operatingMarginPct.toFixed(1)}%`}
              />
              <Readout
                label="Cost ratio"
                value={summary.costRatioPct === null ? "Not derivable" : `${summary.costRatioPct.toFixed(1)}%`}
              />
              <Readout label="Budgeted surplus" value={formatCurrency(summary.budgetedSurplus, config.currencySymbol)} />
              <Readout
                label="Surplus variance vs budget"
                value={formatCurrency(summary.surplusVariance, config.currencySymbol)}
              />
              <Readout
                label="Previous period surplus"
                value={
                  summary.previousPeriodSurplus === null
                    ? "No prior period figures supplied"
                    : formatCurrency(summary.previousPeriodSurplus, config.currencySymbol)
                }
              />
              <Readout label="Internal transfers (excluded)" value={formatCurrency(summary.transfers, config.currencySymbol)} />
            </FinFieldset>
          )}
{summary && (
            <FinFieldset
              title="Gross position (calculated)"
              description="Section 21. Gross profit uses only costs classified as direct."
            >
              <Readout label="Direct costs" value={formatCurrency(summary.directExpenses, config.currencySymbol)} />
              <Readout label="Indirect costs / overhead" value={formatCurrency(summary.indirectExpenses, config.currencySymbol)} />
              <Readout
                label="Gross profit"
                value={formatCurrency(summary.grossProfit, config.currencySymbol)}
              />
              <Readout
                label="Gross margin"
                value={summary.grossMarginPct === null ? "Not derivable" : `${summary.grossMarginPct.toFixed(1)}%`}
              />
            </FinFieldset>
          )}
</>}
/>

{summary && summary.grossProfit === null && (
            <FinanceDataQualityNote
              state="Gross profit not reported"
              detail="No expense line has been classified as a direct cost, so gross profit and gross margin cannot be calculated. Classify at least one line as Direct to publish them. Unclassified lines are treated as overhead, and nothing is promoted into a direct cost on Finance's behalf."
            />
          )}

{summary && !summary.complete && (
            <FinanceDataQualityNote
              state="Surplus cannot be calculated yet"
              detail="A surplus needs both revenue and expenditure. Until both are captured no surplus, no margin and no Executive profitability KPI can be produced - the application will not present half a result as though it were complete."
            />
          )}

<EditableRegister<ExpenseLine>
            title="Operating expenses"
            description="Actual expenditure by category. Budgets are captured separately in the Budgets section."
            addLabel="Add expense line"
            rows={data.expenses}
            onChange={(expenses) => onChange({ ...data, expenses })}
            blank={() => blankExpenseLine("")}
            columns={columns}
            nameFor={(row) => `expense line "${row.description || "untitled"}"`}
            searchKeys={["description", "project", "costCentre", "notes"]}
            searchLabel="Search expense lines"
            dateKey="createdAt"
            extraFields={[
              { key: "categoryId", label: "Category", options: config.expenseCategories },
              { key: "costType", label: "Cost type", options: ["Direct", "Indirect"] },
              { key: "department", label: "Department", options: departmentOptions },
            ]}
            validate={(draft) => {
              const issues: string[] = [];
              if (!draft.categoryId || !config.expenseCategories.includes(draft.categoryId)) {
                issues.push("Choose an expense category.");
              }
              if (draft.actual === null) issues.push("Actual expenditure is required.");
              return issues;
            }}
            editFields={(source, patch) => (
              <>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Expense</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinSelectField label="Category" value={source.categoryId} options={config.expenseCategories.map((c) => ({ value: c, label: c }))} onChange={(categoryId) => patch({ categoryId })} required />
                    <FinSelectField
                      label="Cost type"
                      value={source.costType}
                      options={[{ value: "Direct", label: "Direct" }, { value: "Indirect", label: "Indirect" }]}
                      onChange={(costType) => patch({ costType })}
                      placeholder="Unclassified (counted as overhead)"
                      hint="Direct costs feed gross profit. Unclassified lines count as overhead."
                    />
                    <FinTextField label="Description" value={source.description} onChange={(description) => patch({ description })} required />
                    <FinTextField label="Cost centre" value={source.costCentre} onChange={(costCentre) => patch({ costCentre })} />
                    <FinSelectField label="Department" value={source.department} options={departmentOptions} onChange={(department) => patch({ department })} />
                    <FinTextField label="Project" value={source.project} onChange={(project) => patch({ project })} />
                  </div>
                </div>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Figures and notes</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinNumberField label="Budget" value={source.budget} onChange={(budget) => patch({ budget })} prefix={config.currencySymbol} />
                    <FinNumberField label="Actual" value={source.actual} onChange={(actual) => patch({ actual })} prefix={config.currencySymbol} required />
                    <FinNumberField label="Previous period" value={source.previousPeriod} onChange={(previousPeriod) => patch({ previousPeriod })} prefix={config.currencySymbol} />
                    <FinCheckbox label="Internal transfer" checked={source.isTransfer} onChange={(isTransfer) => patch({ isTransfer })} hint="Excluded from the core operations result." />
                    <FinTextField label="Notes" value={source.notes} onChange={(notes) => patch({ notes })} />
                  </div>
                </div>
              </>
            )}
            readOnly={(source) => (
              <>
                <ReadOnlyField label="Cost type" value={source.costType || "Overhead"} />
                <ReadOnlyField label="Cost centre" value={source.costCentre || "-"} />
                <ReadOnlyField label="Department" value={departmentDisplayName(source.department) || "-"} />
                <ReadOnlyField label="Project" value={source.project || "-"} />
                <ReadOnlyField label="Budget" value={money(source.budget)} />
                <ReadOnlyField label="Actual" value={money(source.actual)} />
                <ReadOnlyField label="Previous period" value={money(source.previousPeriod)} />
                <ReadOnlyField label="Internal transfer" value={source.isTransfer ? "Yes" : "No"} />
                <ReadOnlyField label="Notes" value={source.notes || "-"} />
              </>
            )}
            derived={(source) => (
              <div className="sm:col-span-3">
                <LineReadout
                  label="Derived"
                  text={
                    source.actual === null
                      ? "An actual figure is needed."
                      : source.budget === null
                        ? `Actual ${money(source.actual)} with no budget captured, so no variance can be derived.`
                        : `Actual ${money(source.actual)} against budget ${money(source.budget)}, variance ${money(source.budget - source.actual)}.`
                  }
                />
              </div>
            )}
          />

<FinFieldset title="Section commentary">
            <div className="col-span-full">
              <FinTextArea
                label="Profitability commentary"
                rows={3}
                value={data.commentary}
                onChange={(commentary) => onChange({ ...data, commentary })}
                placeholder="Cost drivers, one-off items, unrealised farming results, anything affecting the margin."
              />
            </div>
          </FinFieldset>
        </>
      )}
    </div>
  );
}