import { formatTimestamp } from "../../../data/format";
import { revealAddedRow } from "../revealAddedRow";
import { useState } from "react";
import { ConfirmDialog, ConfirmRemoveButton } from "../ConfirmDialog";
import { SelectField, TextField } from "../RegisterFields";
import { reportRowsFor } from "../../../data/businessDevelopmentEngine";

/**
 * One table row per report. The old dueDates/submissions shape is still
 * written alongside rows so validation, the KPI engine and old drafts keep
 * working without a migration step.
 */
export interface ProjectReportRowUi {
  id: string;
  createdAt?: string;
  reportType: string;
  dueDate: string;
  submittedDate?: string;
  onTime?: boolean;
}

export interface ProjectReporting {
  frequency: string;
  dueDates: string[];
  submissions: { dueDate: string; submittedDate?: string; onTime?: boolean }[];
  rows?: ProjectReportRowUi[];
  firstDueDate?: string;
  endDate?: string;
}

const MONTHS: Record<string, number> = {
  Monthly: 1,
  Quarterly: 3,
  "Six-monthly": 6,
  Annually: 12,
};

const iso = (date: Date) => date.toISOString().slice(0, 10);

function stateOf(row: ProjectReportRowUi, today: Date): string {
  if (row.submittedDate) return row.submittedDate <= row.dueDate ? "Submitted on time" : "Submitted late";
  if (!row.dueDate) return "Upcoming";
  const days = (new Date(row.dueDate).getTime() - today.getTime()) / 86_400_000;
  if (days < 0) return "Overdue";
  if (days <= 14) return "Due soon";
  return "Upcoming";
}

export function ProjectReportingEditor({
  reporting,
  frequencies,
  reportTypes,
  closeOutDate,
  onChange,
}: {
  reporting: ProjectReporting;
  frequencies: readonly string[];
  reportTypes: readonly string[];
  closeOutDate?: string;
  onChange: (reporting: ProjectReporting) => void;
}) {
  const rows = reportRowsFor(reporting) as ProjectReportRowUi[];
  const today = new Date();

  const commit = (nextRows: ProjectReportRowUi[], patch: Partial<ProjectReporting> = {}) =>
    onChange({
      ...reporting,
      ...patch,
      rows: nextRows,
      dueDates: nextRows.map((r) => r.dueDate),
      submissions: nextRows
        .filter((r) => Boolean(r.submittedDate))
        .map((r) => ({ dueDate: r.dueDate, submittedDate: r.submittedDate! })),
    });

  const patchRow = (index: number, value: Partial<ProjectReportRowUi>) =>
    commit(rows.map((r, i) => (i === index ? { ...r, ...value, onTime: undefined } : r)));

  const [confirmGenerate, setConfirmGenerate] = useState(false);

  /** Submitted rows are always kept, so ask first when there are any. */
  function requestGenerate() {
    if (rows.some((r) => r.submittedDate)) setConfirmGenerate(true);
    else generate();
  }

  function generate() {
    const keep = rows.filter((r) => r.submittedDate);
    const start = new Date(reporting.firstDueDate || iso(today));
    let end = new Date(reporting.endDate || closeOutDate || "");
    if (!Number.isFinite(end.getTime()) || end <= start) {
      end = new Date(start);
      end.setMonth(end.getMonth() + 12);
    }
    const step = MONTHS[reporting.frequency] ?? 12;
    const generated: ProjectReportRowUi[] = [...keep];
    const cursor = new Date(start);
    let count = 0;
    while (cursor <= end && generated.length + count < 24) {
      const dueDate = iso(cursor);
      if (!generated.some((r) => r.dueDate === dueDate) && !generated.some((r, i) => i >= keep.length && r.dueDate === dueDate)) {
        generated.push({
          id: `report-${count}-${dueDate}`,
          createdAt: new Date().toISOString(),
          reportType: reportTypes[0] ?? "Progress report",
          dueDate,
        });
        count += 1;
      }
      cursor.setMonth(cursor.getMonth() + step);
    }
    commit(generated, { firstDueDate: iso(start), endDate: iso(end) });
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-ink/[0.03] p-4 sm:p-5">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Reporting schedule</span>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-3">
        <div className="max-w-xs">
          <SelectField
            label="Frequency"
            value={reporting.frequency}
            options={frequencies}
            onChange={(frequency) => onChange({ ...reporting, frequency })}
          />
        </div>
        <TextField
          label="First due date"
          type="date"
          value={reporting.firstDueDate ?? ""}
          onChange={(firstDueDate) => onChange({ ...reporting, firstDueDate })}
        />
        <TextField
          label="End date"
          type="date"
          value={reporting.endDate ?? closeOutDate ?? ""}
          onChange={(endDate) => onChange({ ...reporting, endDate })}
        />
      </div>
      <button
        type="button"
        onClick={requestGenerate}
        className="self-start rounded-xl border border-ink/15 px-3 py-1.5 text-[11px] font-semibold text-ink hover:bg-ink/5"
      >
        Generate schedule
      </button>
      <ConfirmDialog
        open={confirmGenerate}
        title="Generate schedule?"
        message="Some reports already have submission dates. Those rows are kept and the rest are added."
        onClose={() => setConfirmGenerate(false)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => {} },
          { label: "Keep them and add the rest", onClick: generate },
        ]}
      />

      {rows.length === 0 ? (
        <p className="text-xs text-ink-soft/50">No reports scheduled. Set a first due date and generate a schedule.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white">
          <table className="w-full min-w-[44rem] text-left text-xs">
            <thead className="border-b border-ink/10 text-[10px] uppercase tracking-wide text-ink-soft/50">
              <tr>
                <th className="px-2 py-1.5 font-medium">Report</th>
                <th className="px-2 py-1.5 font-medium">Report type</th>
                <th className="px-2 py-1.5 font-medium">Due date</th>
                <th className="px-2 py-1.5 font-medium">Submitted on</th>
                <th className="px-2 py-1.5 font-medium">State</th>
                <th className="px-2 py-1.5 font-medium">Added</th>
                <th className="px-2 py-1.5 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const state = stateOf(row, today);
                return (
                  <tr key={row.id} className="border-b border-ink/5 last:border-0">
                    <td className="px-2 py-1.5 text-ink-soft/70">Report {index + 1} of {rows.length}</td>
                    <td className="px-2 py-1.5">
                      <select
                        aria-label={`Report ${index + 1} type`}
                        className="rounded-lg border border-ink/10 bg-white px-2 py-1 text-xs"
                        value={row.reportType}
                        onChange={(e) => patchRow(index, { reportType: e.target.value })}
                      >
                        {reportTypes.map((type) => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="date"
                        aria-label={`Report ${index + 1} due date`}
                        className="rounded-lg border border-ink/10 bg-white px-2 py-1 text-xs"
                        value={row.dueDate}
                        onChange={(e) => patchRow(index, { dueDate: e.target.value })}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="date"
                        aria-label={`Report ${index + 1} submitted on`}
                        className="rounded-lg border border-ink/10 bg-white px-2 py-1 text-xs"
                        value={row.submittedDate ?? ""}
                        onChange={(e) => patchRow(index, { submittedDate: e.target.value || undefined })}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`font-medium ${
                          state === "Submitted on time"
                            ? "text-emerald-600"
                            : state === "Overdue"
                              ? "text-rose-500"
                              : state === "Submitted late" || state === "Due soon"
                                ? "text-butter-dark"
                                : "text-ink-soft/50"
                        }`}
                      >
                        {state}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-ink-soft/50">{formatTimestamp(row.createdAt)}</td>
                    <td className="px-2 py-1.5">
                      <ConfirmRemoveButton
                        label="Remove"
                        ariaLabel={`Remove report ${index + 1}`}
                        name={`report ${index + 1}`}
                        onConfirm={() => commit(rows.filter((_, i) => i !== index))}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <button
        type="button"
        onClick={(event) => {
          commit([
            ...rows,
            {
              id: `report-${Date.now().toString(36)}`,
              createdAt: new Date().toISOString(),
              reportType: reportTypes[0] ?? "Progress report",
              dueDate: "",
            },
          ]);
          revealAddedRow(event.currentTarget);
        }}
        className="self-start rounded-xl border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5"
      >
        + Add report row
      </button>
      <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
    </div>
  );
}
