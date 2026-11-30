import { dueReports } from "../../../data/businessDevelopmentEngine";
import type { Opportunity } from "../../../types/businessDevelopment";
import { StatusChip, type ChipTone } from "../StatusChip";

const TONES: Record<string, ChipTone> = { Overdue: "red", "Due soon": "amber", Upcoming: "grey" };

/** Every report still to be submitted, soonest first. About three rows show;
 *  the rest scroll. */
export function ReportsDueStrip({
  projects,
  onQuickSubmit,
}: {
  projects: Opportunity[];
  onQuickSubmit: (projectId: string, rowId: string) => void;
}) {
  const rows = dueReports(projects);
  const overdue = rows.filter((row) => row.state === "Overdue").length;
  return (
    <section data-testid="reports-due" aria-label="Reports due" className="rounded-2xl border border-ink/10 bg-white/70 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">Reports due</h3>
        <p className="text-xs text-ink-soft/60">
          {rows.length} to submit · <span className={overdue > 0 ? "font-semibold text-rose-600" : ""}>{overdue} overdue</span>
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs text-ink-soft/50">No reports are waiting to be submitted.</p>
      ) : (
        <ul tabIndex={0} aria-label="Reports waiting to be submitted" className="mt-2 max-h-[10.5rem] divide-y divide-ink/5 overflow-y-auto rounded-xl border border-ink/10 bg-white outline-none focus-visible:ring-2 focus-visible:ring-butter-dark">
          {rows.map((row) => (
            <li key={`${row.projectId}-${row.rowId}`} className="flex min-h-[3.5rem] flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="min-w-0 flex-[1.4] basis-40">
                <span className="block truncate text-xs font-semibold text-ink">{row.projectName}</span>
                <span className="block truncate text-[11px] text-ink-soft/60">
                  {row.reportType} · {row.period}
                </span>
              </span>
              <span className="text-[11px] text-ink-soft/70">Due {row.dueDate}</span>
              <span className="flex w-20 justify-start">
                <StatusChip status={row.state} tone={TONES[row.state]} compact />
              </span>
              <button
                type="button"
                aria-label={`Quick submit ${row.reportType} for ${row.projectName} due ${row.dueDate}`}
                onClick={() => onQuickSubmit(row.projectId, row.rowId)}
                className="rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5"
              >
                Quick submit
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[10px] text-ink-soft/40">Quick submit records today as the submitted date.</p>
    </section>
  );
}
