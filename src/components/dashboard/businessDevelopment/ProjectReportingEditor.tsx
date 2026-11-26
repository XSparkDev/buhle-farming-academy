import { SelectField, TextField } from "../RegisterFields";

/**
 * Nested editor for a project's reporting schedule.
 *
 * RecordTable cannot hold a list inside a cell, so due dates and the actual
 * submissions against them are edited here. "On time" is never typed: it is
 * derived from the submitted date against the due date.
 */
export interface ProjectReporting {
  frequency: string;
  dueDates: string[];
  submissions: { dueDate: string; submittedDate?: string; onTime?: boolean }[];
}

export function ProjectReportingEditor({
  reporting,
  frequencies,
  onChange,
}: {
  reporting: ProjectReporting;
  frequencies: readonly string[];
  onChange: (reporting: ProjectReporting) => void;
}) {
  const patchSubmission = (index: number, value: Partial<ProjectReporting["submissions"][number]>) =>
    onChange({
      ...reporting,
      submissions: reporting.submissions.map((s, i) => (i === index ? { ...s, ...value } : s)),
    });

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-ink/[0.03] p-3">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Reporting schedule</span>
      <div className="max-w-xs">
        <SelectField
          label="Frequency"
          value={reporting.frequency}
          options={frequencies}
          onChange={(frequency) => onChange({ ...reporting, frequency })}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-ink-soft/60">Due dates</span>
        {reporting.dueDates.map((date, index) => (
          <div key={`${date}-${index}`} className="flex items-start gap-2">
            <div className="w-full max-w-xs">
              <TextField
                label={`Due date ${index + 1}`}
                type="date"
                value={date}
                onChange={(value) =>
                  onChange({
                    ...reporting,
                    dueDates: reporting.dueDates.map((d, i) => (i === index ? value : d)),
                  })
                }
              />
            </div>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...reporting,
                  dueDates: reporting.dueDates.filter((_, i) => i !== index),
                  submissions: reporting.submissions.filter((s) => s.dueDate !== date),
                })
              }
              className="mt-4 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange({ ...reporting, dueDates: [...reporting.dueDates, ""] })}
          className="self-start rounded-xl border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5"
        >
          + Add due date
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-ink-soft/60">Actual submissions</span>
        {reporting.submissions.map((submission, index) => {
          const onTime = submission.onTime ?? Boolean(submission.submittedDate && submission.submittedDate <= submission.dueDate);
          return (
            <div
              key={`${submission.dueDate}-${index}`}
              className="grid grid-cols-1 items-start gap-2 rounded-xl border border-ink/10 bg-white p-2 sm:grid-cols-3"
            >
              <div className="flex items-center justify-between sm:col-span-3">
                <span className="text-[11px] font-medium text-ink-soft/50">Submission {index + 1}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...reporting, submissions: reporting.submissions.filter((_, i) => i !== index) })
                  }
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Remove
                </button>
              </div>
              <SelectField
                label="Due date"
                value={submission.dueDate}
                options={reporting.dueDates}
                onChange={(dueDate) => patchSubmission(index, { dueDate })}
              />
              <TextField
                label="Submitted on"
                type="date"
                value={submission.submittedDate ?? ""}
                onChange={(submittedDate) => patchSubmission(index, { submittedDate })}
              />
              <span className={`text-[11px] font-semibold ${onTime ? "text-emerald-600" : "text-rose-500"}`}>
                {onTime ? "On time" : "Late or not yet submitted"}
              </span>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() =>
            onChange({
              ...reporting,
              submissions: [...reporting.submissions, { dueDate: reporting.dueDates[0] ?? "" }],
            })
          }
          className="self-start rounded-xl border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5"
        >
          + Add submission
        </button>
      </div>
      <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
    </div>
  );
}
