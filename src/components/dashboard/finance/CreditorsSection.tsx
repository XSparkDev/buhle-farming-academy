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
import type { CreditorRecord, FinanceConfig, FinanceCreditorsData, FinanceReport } from "../../../types/finance";
import { FINANCE_KPI_IDS, calculateCreditors, daysOverdue, formatCurrency } from "../../../data/financeEngine";
import { RECEIVABLE_STATUSES, blankCreditorRecord } from "../../../data/financeSeed";

/**
 * Section 18 - Creditors.
 *
 * The mirror of Debtors: one row per supplier invoice, with the outstanding
 * balance and ageing derived rather than typed.
 */
export function CreditorsSection({
  report,
  data,
  onChange,
  kpis,
  config,
  departmentOptions,
}: {
  report: FinanceReport;
  data: FinanceCreditorsData;
  onChange: (data: FinanceCreditorsData) => void;
  kpis: Kpi[];
  config: FinanceConfig;
  departmentOptions: readonly Department[];
}) {
  const summary = calculateCreditors(data, config.ageingBuckets);
  const kpi = (id: string) => kpis.find((k) => k.id === id);

  const columns: SummaryColumn<CreditorRecord>[] = [
    { key: "supplier", label: "Supplier", render: (row) => row.supplier || row.invoiceNumber || "New creditor" },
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
        row.invoiceAmount === null ? "-" : formatCurrency(row.invoiceAmount - (row.amountPaid ?? 0), config.currencySymbol),
    },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <FinanceSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />

      <FinanceNotApplicableToggle
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Creditors reporting"
      />

      {data.notApplicable ? (
        <FinEmptyRow text="Creditors marked Not Applicable. No creditor KPI will be derived and submission will not be blocked." />
      ) : (
        <>
          <SectionPanel
  previewStatus={previewFinanceStatus}
  items={[
              {
                kpi: kpi(FINANCE_KPI_IDS.creditorsTotal),
                value: summary?.totalOutstanding ?? null,
                emptyNote: "No creditor records supplied yet.",
                label: "Total creditors",
              },
              {
                kpi: kpi(FINANCE_KPI_IDS.creditors90Plus),
                value: summary?.severeOverdue ?? null,
                emptyNote: "No creditor records supplied yet.",
                label: `Creditors ${summary?.severeBucketLabel ?? "90 days"} and beyond`,
              },
            ]}
  preview={(items) => <FinanceWarningPreview
            currencySymbol={config.currencySymbol}
            items={items}
          />}
  figures={<>
<AgeingPanel summary={summary} config={config} audience="Creditors" obligationLabel="money Buhle owes" />
  </>}
/>

<EditableRegister<CreditorRecord>
            title="Supplier invoices"
            description="Every unpaid or part-paid supplier invoice at period end."
            addLabel="Add creditor"
            rows={data.records}
            onChange={(records) => onChange({ ...data, records })}
            blank={() => blankCreditorRecord()}
            columns={columns}
            nameFor={(row) => `creditor "${row.supplier || row.invoiceNumber || "untitled"}"`}
            searchKeys={["supplier", "invoiceNumber", "department", "project", "responsibleOwner", "notes"]}
            searchLabel="Search supplier or invoice"
            statusKey="status"
            statuses={RECEIVABLE_STATUSES}
            ownerKey="responsibleOwner"
            owners={[...new Set(data.records.map((r) => r.responsibleOwner).filter(Boolean))]}
            dateKey="dueDate"
            extraFields={[{ key: "department", label: "Department", options: departmentOptions }]}
            validate={(draft, others) => {
              const issues: string[] = [];
              const blank = (value: string | null | undefined) => value === null || value === undefined || String(value).trim() === "";
              if (blank(draft.supplier)) issues.push("Supplier is required.");
              if (blank(draft.invoiceNumber)) issues.push("Invoice number is required.");
              if (blank(draft.dueDate)) issues.push("Due date is required.");
              if (draft.invoiceAmount === null) issues.push("Invoice amount is required.");
              if (!blank(draft.invoiceNumber) && others.some((r) => r.invoiceNumber.trim().toLowerCase() === draft.invoiceNumber.trim().toLowerCase())) {
                issues.push(`Duplicate invoice "${draft.invoiceNumber}".`);
              }
              if (!blank(draft.invoiceDate) && !blank(draft.dueDate) && new Date(draft.dueDate).getTime() < new Date(draft.invoiceDate).getTime()) {
                issues.push("Due date cannot be before the invoice date.");
              }
              if (draft.invoiceAmount !== null && draft.amountPaid !== null && draft.amountPaid > draft.invoiceAmount) {
                issues.push(`Amount paid (${draft.amountPaid}) exceeds the invoice amount (${draft.invoiceAmount}).`);
              }
              if (draft.status === "Paid" && draft.invoiceAmount !== null && draft.amountPaid !== null && draft.invoiceAmount - draft.amountPaid > 1) {
                issues.push(`Marked Paid but ${Math.round(draft.invoiceAmount - draft.amountPaid)} is still outstanding.`);
              }
              return issues;
            }}
            editFields={(source, patch) => (
              <>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Invoice</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinTextField label="Supplier" value={source.supplier} onChange={(supplier) => patch({ supplier })} required />
                    <FinTextField label="Invoice number" value={source.invoiceNumber} onChange={(invoiceNumber) => patch({ invoiceNumber })} required />
                    <FinTextField label="Invoice date" type="date" value={source.invoiceDate} onChange={(invoiceDate) => patch({ invoiceDate })} />
                    <FinTextField label="Due date" type="date" value={source.dueDate} onChange={(dueDate) => patch({ dueDate })} required />
                    <FinSelectField label="Department" value={source.department} options={departmentOptions} onChange={(department) => patch({ department })} />
                    <FinTextField label="Cost centre" value={source.costCentre} onChange={(costCentre) => patch({ costCentre })} />
                    <FinTextField label="Project" value={source.project} onChange={(project) => patch({ project })} />
                  </div>
                </div>
                <div className="sm:col-span-3 flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Amounts and payment</p>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FinNumberField label="Invoice amount" value={source.invoiceAmount} onChange={(invoiceAmount) => patch({ invoiceAmount })} prefix={config.currencySymbol} required />
                    <FinNumberField label="Amount paid" value={source.amountPaid} onChange={(amountPaid) => patch({ amountPaid })} prefix={config.currencySymbol} hint="0 if nothing paid." />
                    <FinNumberField label="Previous period outstanding" value={source.previousPeriodOutstanding} onChange={(previousPeriodOutstanding) => patch({ previousPeriodOutstanding })} prefix={config.currencySymbol} />
                    <FinSelectField label="Status" value={source.status} options={RECEIVABLE_STATUSES.map((s) => ({ value: s, label: s }))} onChange={(status) => patch({ status })} placeholder="Not stated" />
                    <FinTextField label="Payment date" type="date" value={source.paymentDate} onChange={(paymentDate) => patch({ paymentDate })} />
                    <FinTextField label="Responsible owner" value={source.responsibleOwner} onChange={(responsibleOwner) => patch({ responsibleOwner })} />
                    <FinTextField label="Notes" value={source.notes} onChange={(notes) => patch({ notes })} />
                  </div>
                </div>
              </>
            )}
            readOnly={(source) => (
              <>
                <ReadOnlyField label="Invoice number" value={source.invoiceNumber || "-"} />
                <ReadOnlyField label="Invoice date" value={source.invoiceDate || "-"} />
                <ReadOnlyField label="Due date" value={source.dueDate || "-"} />
                <ReadOnlyField label="Department" value={departmentDisplayName(source.department) || "-"} />
                <ReadOnlyField label="Cost centre" value={source.costCentre || "-"} />
                <ReadOnlyField label="Project" value={source.project || "-"} />
                <ReadOnlyField label="Invoice amount" value={source.invoiceAmount === null ? "-" : formatCurrency(source.invoiceAmount, config.currencySymbol)} />
                <ReadOnlyField label="Amount paid" value={source.amountPaid === null ? "-" : formatCurrency(source.amountPaid, config.currencySymbol)} />
                <ReadOnlyField label="Previous period outstanding" value={source.previousPeriodOutstanding === null ? "-" : formatCurrency(source.previousPeriodOutstanding, config.currencySymbol)} />
                <ReadOnlyField label="Payment date" value={source.paymentDate || "-"} />
                <ReadOnlyField label="Responsible owner" value={source.responsibleOwner || "-"} />
                <ReadOnlyField label="Notes" value={source.notes || "-"} />
              </>
            )}
            derived={(source) => {
              const outstanding = source.invoiceAmount === null ? null : source.invoiceAmount - (source.amountPaid ?? 0);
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
                label="Creditors commentary"
                rows={3}
                value={data.commentary}
                onChange={(commentary) => onChange({ ...data, commentary })}
                placeholder="Disputes, payment plans, early settlement discounts and any expected late payments."
              />
            </div>
          </FinFieldset>
        </>
      )}
    </div>
  );
}
