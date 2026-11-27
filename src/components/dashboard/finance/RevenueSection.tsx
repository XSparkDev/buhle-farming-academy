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
  FinanceNotApplicableToggle,
  FinanceSourceTag,
  FinanceWarningPreview,
  LineReadout,
  Readout,
} from "./FinanceSectionChrome";
import type { Kpi } from "../../../types";
import type { FinanceConfig, FinanceReport, FinanceRevenueData, RevenueLine } from "../../../types/finance";
import { FINANCE_KPI_IDS, calculateRevenue, formatCurrency } from "../../../data/financeEngine";
import { blankRevenueLine } from "../../../data/financeSeed";

/**
 * Section 6 - Revenue.
 *
 * Finance types the raw figures (budget, actual, previous period, YTD budget,
 * YTD actual) and the engine derives everything else. Section 7 is explicit
 * that Finance never types a variance or an achievement percentage, so this
 * component renders no percentage input and no editable variance.
 */
export function RevenueSection({
  report,
  data,
  onChange,
  kpis,
  config,
}: {
  report: FinanceReport;
  data: FinanceRevenueData;
  onChange: (data: FinanceRevenueData) => void;
  kpis: Kpi[];
  config: FinanceConfig;
}) {
  const summary = calculateRevenue(data, config.revenueCategories);
  const kpi = (id: string) => kpis.find((k) => k.id === id);
  const categoryLabel = (id: string) => config.revenueCategories.find((c) => c.id === id)?.label ?? "-";

  const columns: SummaryColumn<RevenueLine>[] = [
    {
      key: "description",
      label: "Description",
      render: (row) => row.description || row.counterparty || "New revenue line",
    },
    { key: "category", label: "Category", render: (row) => categoryLabel(row.categoryId) },
    { key: "counterparty", label: "Customer / funder", render: (row) => row.counterparty || "-" },
    { key: "budget", label: "Budget", render: (row) => (row.budget === null ? "-" : formatCurrency(row.budget, config.currencySymbol)) },
    { key: "actual", label: "Actual", render: (row) => (row.actual === null ? "-" : formatCurrency(row.actual, config.currencySymbol)) },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <FinanceSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />

      <FinanceNotApplicableToggle
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Revenue reporting"
      />

      {data.notApplicable ? (
        <FinEmptyRow text="Revenue marked Not Applicable for this period. No revenue KPI will be derived and submission will not be blocked." />
      ) : (
        <>
          <SectionPanel
  previewStatus={previewFinanceStatus}
  items={[
              {
                kpi: kpi(FINANCE_KPI_IDS.revenue),
                value: summary?.currentPeriodRevenue ?? null,
                emptyNote: "No revenue lines supplied yet.",
                label: "Total revenue",
              },
              {
                kpi: kpi(FINANCE_KPI_IDS.donorFunding),
                value: summary?.donorFunding ?? null,
                emptyNote: "No donor or funder lines supplied yet.",
                label: "Donor / funder funding",
              },
            ]}
  preview={(items) => <FinanceWarningPreview
            currencySymbol={config.currencySymbol}
            items={items}
          />}
  figures={<>
{summary && (
            <FinFieldset title="Revenue totals (calculated)" description="Derived by the Finance engine. These are never typed by Finance.">
              <Readout label="Budgeted revenue" value={formatCurrency(summary.budget, config.currencySymbol)} />
              <Readout label="Actual revenue" value={formatCurrency(summary.currentPeriodRevenue, config.currencySymbol)} />
              <Readout label="Variance" value={formatCurrency(summary.variance, config.currencySymbol)} />
              <Readout label="Achievement" value={summary.achievementPct === null ? "Not derivable" : `${summary.achievementPct.toFixed(1)}%`} />
              <Readout label="Growth vs previous period" value={summary.growthPct === null ? "No prior period supplied" : `${summary.growthPct.toFixed(1)}%`} />
              <Readout label="Donor / funder income" value={formatCurrency(summary.donorFunding, config.currencySymbol)} />
              <Readout label="Commercial farming income" value={formatCurrency(summary.farmingRevenue, config.currencySymbol)} />
              <Readout label="Internal transfers (excluded from surplus)" value={formatCurrency(summary.transferAmount, config.currencySymbol)} />
              <Readout label="Revenue lines counted" value={String(summary.lineCount)} />
            </FinFieldset>
          )}
</>}
/>

<EditableRegister<RevenueLine>
            title="Revenue lines"
            description="One line per income source. Mark internal transfers so they stay out of the core operations surplus."
            addLabel="Add revenue line"
            rows={data.lines}
            onChange={(lines) => onChange({ ...data, lines })}
            blank={() => blankRevenueLine(config.revenueCategories[0]?.id ?? "other")}
            columns={columns}
            nameFor={(row) => `revenue line "${row.description || "untitled"}"`}
            searchKeys={["description", "counterparty", "project", "programme", "notes"]}
            searchLabel="Search revenue lines"
            dateKey="createdAt"
            extraFields={[
              {
                key: "categoryId",
                label: "Category",
                options: config.revenueCategories.map((c) => c.id),
              },
            ]}
            validate={(draft) => {
              const issues: string[] = [];
              if (!draft.categoryId || !config.revenueCategories.some((c) => c.id === draft.categoryId)) {
                issues.push("Choose a revenue category.");
              }
              if (draft.actual === null) issues.push("Actual revenue is required.");
              if (draft.actual !== null && draft.actual < 0 && !draft.isTransfer) {
                issues.push("External revenue cannot be negative - use a reduction line or record it as a transfer.");
              }
              if (draft.budget !== null && draft.actual !== null && draft.budget > 0 && draft.actual > draft.budget * 3) {
                issues.push("Actual revenue is more than three times the budget - check this is not a units error.");
              }
              return issues;
            }}
            editFields={(source, patch) => (
              <>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Line</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinSelectField
                      label="Category"
                      value={source.categoryId}
                      options={config.revenueCategories.map((c) => ({ value: c.id, label: c.label }))}
                      onChange={(categoryId) => patch({ categoryId })}
                      required
                    />
                    <FinTextField label="Description" value={source.description} onChange={(description) => patch({ description })} required />
                    <FinTextField label="Customer / funder" value={source.counterparty} onChange={(counterparty) => patch({ counterparty })} />
                    <FinTextField label="Cost centre" value={source.costCentre} onChange={(costCentre) => patch({ costCentre })} />
                    <FinTextField label="Project" value={source.project} onChange={(project) => patch({ project })} />
                    <FinTextField label="Programme / course" value={source.programme} onChange={(programme) => patch({ programme })} hint="Optional" />
                  </div>
                </div>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Figures</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinNumberField label="Budget" value={source.budget} onChange={(budget) => patch({ budget })} prefix={config.currencySymbol} required />
                    <FinNumberField label="Actual" value={source.actual} onChange={(actual) => patch({ actual })} prefix={config.currencySymbol} required />
                    <FinNumberField label="Previous period" value={source.previousPeriod} onChange={(previousPeriod) => patch({ previousPeriod })} prefix={config.currencySymbol} />
                    <FinNumberField label="YTD budget" value={source.ytdBudget} onChange={(ytdBudget) => patch({ ytdBudget })} prefix={config.currencySymbol} />
                    <FinNumberField label="YTD actual" value={source.ytdActual} onChange={(ytdActual) => patch({ ytdActual })} prefix={config.currencySymbol} />
                  </div>
                </div>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Treatment and notes</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinCheckbox
                      label="Internal transfer"
                      checked={source.isTransfer}
                      onChange={(isTransfer) => patch({ isTransfer })}
                      hint="Excluded from the core operations surplus and from external revenue."
                    />
                    <FinTextField label="Notes" value={source.notes} onChange={(notes) => patch({ notes })} />
                  </div>
                </div>
              </>
            )}
            readOnly={(source) => (
              <>
                <ReadOnlyField label="Category" value={categoryLabel(source.categoryId)} />
                <ReadOnlyField label="Customer / funder" value={source.counterparty || "-"} />
                <ReadOnlyField label="Cost centre" value={source.costCentre || "-"} />
                <ReadOnlyField label="Project" value={source.project || "-"} />
                <ReadOnlyField label="Programme / course" value={source.programme || "-"} />
                <ReadOnlyField label="Budget" value={source.budget === null ? "-" : formatCurrency(source.budget, config.currencySymbol)} />
                <ReadOnlyField label="Actual" value={source.actual === null ? "-" : formatCurrency(source.actual, config.currencySymbol)} />
                <ReadOnlyField label="Previous period" value={source.previousPeriod === null ? "-" : formatCurrency(source.previousPeriod, config.currencySymbol)} />
                <ReadOnlyField label="YTD budget" value={source.ytdBudget === null ? "-" : formatCurrency(source.ytdBudget, config.currencySymbol)} />
                <ReadOnlyField label="YTD actual" value={source.ytdActual === null ? "-" : formatCurrency(source.ytdActual, config.currencySymbol)} />
                <ReadOnlyField label="Internal transfer" value={source.isTransfer ? "Yes" : "No"} />
                <ReadOnlyField label="Notes" value={source.notes || "-"} />
              </>
            )}
            derived={(source) => (
              <div className="sm:col-span-3">
                <LineReadout
                  label={`Derived for ${categoryLabel(source.categoryId)}`}
                  text={
                    source.actual === null || source.budget === null
                      ? "Budget and actual are both needed to derive a variance."
                      : `Variance ${formatCurrency(source.budget - source.actual, config.currencySymbol)} against budget of ${formatCurrency(source.budget, config.currencySymbol)}.`
                  }
                />
              </div>
            )}
          />

<FinFieldset title="Section commentary">
            <div className="col-span-full">
              <FinTextArea
                label="Revenue commentary"
                rows={3}
                value={data.commentary}
                onChange={(commentary) => onChange({ ...data, commentary })}
                placeholder="Material variances, new or lost income streams, funding decisions pending."
              />
            </div>
          </FinFieldset>
        </>
      )}
    </div>
  );
}
