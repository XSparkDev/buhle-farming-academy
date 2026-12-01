import { formatDate } from "../../../data/format";
import { useEffect, useRef, useState } from "react";
import { dueReports, type DueReport } from "../../../data/businessDevelopmentEngine";
import type { Opportunity } from "../../../types/businessDevelopment";
import { StatusChip, type ChipTone } from "../StatusChip";

const TONES: Record<string, ChipTone> = { Overdue: "red", "Due soon": "amber", Upcoming: "grey" };

/** How long a submitted row stays, showing that it worked. */
export const DONE_ROW_MS = 900;

const keyOf = (row: DueReport) => `${row.projectId}-${row.rowId}`;

/** Every report still to be submitted, soonest first. About three rows show;
 *  the rest scroll. */
export function ReportsDueStrip({
  projects,
  onQuickSubmit,
}: {
  projects: Opportunity[];
  onQuickSubmit: (projectId: string, rowId: string) => void;
}) {
  const due = dueReports(projects);
  // The counts follow the data at once. The row itself lingers for a moment as
  // "Submitted", with its button off, so the click is seen to have worked.
  const overdue = due.filter((row) => row.state === "Overdue").length;
  const [leaving, setLeaving] = useState<DueReport[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const dueKeys = new Set(due.map(keyOf));
  const done = leaving.filter((row) => !dueKeys.has(keyOf(row)));
  const rows = [...due, ...done].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  function submit(row: DueReport) {
    setLeaving((current) => [...current.filter((r) => keyOf(r) !== keyOf(row)), row]);
    timers.current.push(
      setTimeout(() => setLeaving((current) => current.filter((r) => keyOf(r) !== keyOf(row))), DONE_ROW_MS)
    );
    // The button is about to be switched off, which would drop keyboard focus.
    // The panel keeps it, and the next Tab goes to Undo.
    panel.current?.focus();
    onQuickSubmit(row.projectId, row.rowId);
  }
  return (
    <section
      ref={panel}
      tabIndex={-1}
      data-tab-to-toast
      data-testid="reports-due"
      aria-label="Reports due"
      className="rounded-2xl border border-ink/10 bg-white/70 p-4 outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">Reports due</h3>
        <p className="text-xs text-ink-soft/60">
          {due.length} to submit · <span className={overdue > 0 ? "font-semibold text-rose-600" : ""}>{overdue} overdue</span>
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <span aria-hidden="true">✓</span> All reports are up to date
        </p>
      ) : (
        <ul tabIndex={0} aria-label="Reports waiting to be submitted" className="mt-2 max-h-[10.5rem] divide-y divide-ink/5 overflow-y-auto rounded-xl border border-ink/10 bg-white outline-none focus-visible:ring-2 focus-visible:ring-butter-dark">
          {rows.map((row) => {
            const submitted = !dueKeys.has(keyOf(row));
            return (
            <li key={keyOf(row)} className="flex min-h-[3.5rem] flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="min-w-0 flex-[1.4] basis-40">
                <span className="block truncate text-xs font-semibold text-ink">{row.projectName}</span>
                <span className="block truncate text-[11px] text-ink-soft/60">
                  {row.reportType} · {row.period}
                </span>
              </span>
              <span className="text-[11px] text-ink-soft/70">Due {formatDate(row.dueDate)}</span>
              <span className="flex w-20 justify-start">
                <StatusChip status={submitted ? "Submitted" : row.state} tone={submitted ? "green" : TONES[row.state]} compact />
              </span>
              <button
                type="button"
                aria-label={`Quick submit ${row.reportType} for ${row.projectName} due ${formatDate(row.dueDate)}`}
                disabled={submitted}
                onClick={() => submit(row)}
                className="min-w-[6.5rem] rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700"
              >
                {submitted ? "Done ✓" : "Quick submit"}
              </button>
            </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-[10px] text-ink-soft/40">Quick submit records today as the submitted date.</p>
    </section>
  );
}
