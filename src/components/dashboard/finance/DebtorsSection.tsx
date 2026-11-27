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
  FinanceNotApplicableToggle,
  FinanceSourceTag,
  FinanceWarningPreview,
  LineReadout,
} from "./FinanceSectionChrome";
import { AgeingPanel } from "./AgeingPanel";
import type { Department, Kpi } from "../../../types";
import type { DebtorRecord, FinanceConfig, FinanceDebtorsData, FinanceReport } from "../../../types/finance";
import { FINANCE_KPI_IDS, calculateDebtors, daysOverdue, formatCurrency } from "../../../data/financeEngine";
import { RECEIVABLE_STATUSES, blankDebtorRecord } from "../../../data/financeSeed";

/**
 * Section 15 - Debtors.
 *
 * One row per customer invoice. Days overdue is derived from the due date and
 * the outstanding balance from invoice less received, so Finance supplies facts
 * rather than ageing verdicts (Section 16).
 */
export function DebtorsSection({
  report,
  data,
  onChange,
  kpis,
  config,
  departmentOptions,
}: {
  report: FinanceReport;
  data: FinanceDebtorsData;
  onChange: (data: FinanceDebtorsData) => void;
  kpis: Kpi[];
  config: FinanceConfig;
  departmentOptions: readonly Department[];
}) {
  const summary = calculateDebtors(data, config.ageingBuckets);
  const kpi = (id: string) => kpis.find((k) => k.id === id);

  const columns: SummaryColumn<DebtorRecord>[] = [
    { key: "customer", label: "Customer", render: (row) => row.customer || row.invoiceNumber || "New debtor" },
    { key: "invoiceNumber", label: "Invoice", render: (row) => row.invoiceNumber || "-" },
    { key: "dueDate", label: "Due", render: (row) => row.dueDate || "-" },
    {
      key: "invoiceAmount",
      label: "Invoice amount",
      render: (row) => (row.invoiceAmount === null ? "-" : formatCurrency(row.invoiceAmount, config.currencySymbol)),
    },
    {
      key: "outstanding",
      label: "Outstanding",
      render: (row) =>
        row.invoiceAmount === null
          ? "-"
          : formatCurrency(row.invoiceAmount - (row.amountReceived ?? 0), config.currencySymbol),
    },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <FinanceSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />

      <FinanceNotApplicableToggle
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Debtors reporting"
      />

      {data.notApplicable ? (
        <FinEmptyRow text="Debtors marked Not Applicable. No debtor KPI will be derived and submission will not be blocked." />
      ) : (
        <>
          <SectionPanel
  previewStatus={previewFinanceStatus}
  items={[
              {
                kpi: kpi(FINANCE_KPI_IDS.debtorsTotal),
                value: summary?.totalOutstanding ?? null,
                emptyNote: "No debtor records supplied yet.",
                label: "Total debtors",
              },
              {
                kpi: kpi(FINANCE_KPI_IDS.debtors90Plus),
                value: summary?.severeOverdue ?? null,
                emptyNote: "No debtor records supplied yet.",
                label: `Debtors ${summary?.severeBucketLabel ?? "90 days"} and beyond`,
              },
              {
                kpi: kpi(FINANCE_KPI_IDS.collectionRate),
                value: summary?.collectionRatePct ?? null,
                emptyNote: "No debtor amounts supplied yet.",
                label: "Collection rate",
              },
            ]}
  preview={(items) => <FinanceWarningPreview
            currencySymbol={config.currencySymbol}
            items={items}
          />}
  figures={<>
<AgeingPanel summary={summary} config={config} audience="Debtors" obligationLabel="money owed to Buhle" />
  </>}
/>

<EditableRegister<DebtorRecord>
            title="Customer invoices"
            description="Every unpaid or part-paid customer invoice at period end."
            addLabel="Add debtor"
            rows={data.records}
            onChange={(records) => onChange({ ...data, records })}
            blank={() => blankDebtorRecord()}
            columns={columns}
            nameFor={(row) => `debtor "${row.customer || row.invoiceNumber || "untitled"}"`}
            searchKeys={["customer", "invoiceNumber", "description", "project", "responsibleOwner", "notes"]}
            searchLabel="Search customer or invoice"
            statusKey="status"
            statuses={RECEIVABLE_STATUSES}
            ownerKey="responsibleOwner"
            owners={[...new Set(data.records.map((r) => r.responsibleOwner).filter(Boolean))]}
            dateKey="dueDate"
            extraFields={[{ key: "department", label: "Department", options: departmentOptions }]}
            validate={(draft, others) => {
              const issues: string[] = [];
              const blank = (value: string | null | undefined) => value === null || value === undefined || String(value).trim() === "";
              if (blank(draft.customer)) issues.push("Customer is required.");
              if (blank(draft.invoiceNumber)) issues.push("Invoice number is required.");
              if (blank(draft.dueDate)) issues.push("Due date is required.");
              if (draft.invoiceAmount === null) issues.push("Invoice amount is required.");
              if (!blank(draft.invoiceNumber) && others.some((r) => r.invoiceNumber.trim().toLowerCase() === draft.invoiceNumber.trim().toLowerCase())) {
                issues.push(`Duplicate invoice "${draft.invoiceNumber}".`);
              }
              if (!blank(draft.invoiceDate) && !blank(draft.dueDate) && new Date(draft.dueDate).getTime() < new Date(draft.invoiceDate).getTime()) {
                issues.push("Due date cannot be before the invoice date.");
              }
              if (draft.invoiceAmount !== null && draft.amountReceived !== null && draft.amountReceived > draft.invoiceAmount) {
                issues.push(`Amount received (${draft.amountReceived}) exceeds the invoice amount (${draft.invoiceAmount}).`);
              }
              if (draft.status === "Paid" && draft.invoiceAmount !== null && draft.amountReceived !== null && draft.invoiceAmount - draft.amountReceived > 1) {
                issues.push(`Marked Paid but ${Math.round(draft.invoiceAmount - draft.amountReceived)} is still outstanding.`);
              }
              return issues;
            }}
            editFields={(source, patch) => (
              <>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Invoice</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinTextField label="Customer" value={source.customer} onChange={(customer) => patch({ customer })} required />
                    <FinTextField label="Invoice number" value={source.invoiceNumber} onChange={(invoiceNumber) => patch({ invoiceNumber })} required />
                    <FinTextField label="Description" value={source.description} onChange={(description) => patch({ description })} />
                    <FinSelectField label="Department" value={source.department} options={departmentOptions} onChange={(department) => patch({ department })} />
                    <FinTextField label="Project" value={source.project} onChange={(project) => patch({ project })} />
                    <FinTextField label="Invoice date" type="date" value={source.invoiceDate} onChange={(invoiceDate) => patch({ invoiceDate })} />
                    <FinTextField label="Due date" type="date" value={source.dueDate} onChange={(dueDate) => patch({ dueDate })} required />
                  </div>
                </div>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Amounts and follow-up</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinNumberField label="Invoice amount" value={source.invoiceAmount} onChange={(invoiceAmount) => patch({ invoiceAmount })} prefix={config.currencySymbol} required />
                    <FinNumberField label="Amount received" value={source.amountReceived} onChange={(amountReceived) => patch({ amountReceived })} prefix={config.currencySymbol} hint="0 if nothing received." />
                    <FinNumberField label="Previous period outstanding" value={source.previousPeriodOutstanding} onChange={(previousPeriodOutstanding) => patch({ previousPeriodOutstanding })} prefix={config.currencySymbol} hint="Needed to detect a growing balance." />
                    <FinSelectField label="Status" value={source.status} options={RECEIVABLE_STATUSES.map((s) => ({ value: s, label: s }))} onChange={(status) => patch({ status })} placeholder="Not stated" />
                    <FinTextField label="Responsible owner" value={source.responsibleOwner} onChange={(responsibleOwner) => patch({ responsibleOwner })} />
                    <FinTextField label="Follow-up date" type="date" value={source.followUpDate} onChange={(followUpDate) => patch({ followUpDate })} />
                    <FinTextField label="Notes" value={source.notes} onChange={(notes) => patch({ notes })} />
                  </div>
                </div>
              </>
            )}
            readOnly={(source) => (
              <>
                <ReadOnlyField label="Invoice number" value={source.invoiceNumber || "-"} />
                <ReadOnlyField label="Description" value={source.description || "-"} />
                <ReadOnlyField label="Department" value={departmentDisplayName(source.department) || "-"} />
                <ReadOnlyField label="Invoice date" value={source.invoiceDate || "-"} />
                <ReadOnlyField label="Due date" value={source.dueDate || "-"} />
                <ReadOnlyField label="Invoice amount" value={source.invoiceAmount === null ? "-" : formatCurrency(source.invoiceAmount, config.currencySymbol)} />
                <ReadOnlyField label="Amount received" value={source.amountReceived === null ? "-" : formatCurrency(source.amountReceived, config.currencySymbol)} />
                <ReadOnlyField label="Previous period outstanding" value={source.previousPeriodOutstanding === null ? "-" : formatCurrency(source.previousPeriodOutstanding, config.currencySymbol)} />
                <ReadOnlyField label="Responsible owner" value={source.responsibleOwner || "-"} />
                <ReadOnlyField label="Follow-up date" value={source.followUpDate || "-"} />
                <ReadOnlyField label="Notes" value={source.notes || "-"} />
              </>
            )}
            derived={(source) => {
              const outstanding = source.invoiceAmount === null ? null : source.invoiceAmount - (source.amountReceived ?? 0);
              const days = daysOverdue(source.dueDate);
              return (
                <div className="sm:col-span-3">
                  <LineReadout
                    label="Derived"
                    text={
                      outstanding === null
                        ? "An invoice amount is needed to derive the outstanding balance."
                        : `Outstanding ${formatCurrency(outstanding, config.currencySymbol)}, ${days === null ? "cannot be aged without a due date" : days <= 0 ? "not yet due" : `${days} days overdue`}.`
                    }
                  />
                </div>
              );
            }}
          />

<FinFieldset title="Section commentary">
            <div className="col-span-full">
              <FinTextArea
                label="Debtors commentary"
                rows={3}
                value={data.commentary}
                onChange={(commentary) => onChange({ ...data, commentary })}
                placeholder="Dispute status, collection action taken, credit notes, customers expected to pay late."
              />
            </div>
          </FinFieldset>
        </>
      )}
    </div>
  );
}
