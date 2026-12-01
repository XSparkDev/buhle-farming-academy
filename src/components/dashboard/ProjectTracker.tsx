import { formatDate } from "../../data/format";
import { FilteredTable } from "./FilteredTable";
import { projectTrackerFlag, type TrackedProject } from "../../data/projectTracker";

/** Read-only dummy Project Tracker, shown on the Farmer Support page. The figures are examples, not submitted KPIs. */
export function ProjectTracker({ projects }: { projects: TrackedProject[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-dashed border-ink/20 bg-white/40 px-4 py-3">
        <p className="text-sm font-semibold text-ink">Project Tracker</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft/50">
          Demo - requirements to be confirmed with the client. This tracker is kept in this demo session only and is
          not part of any submission.
        </p>
      </div>
      <div className="card-surface overflow-x-auto rounded-3xl border border-ink/10 shadow-sm">
        <FilteredTable rows={projects} searchLabel="Search tracker projects" textOf={(p) => `${p.project} ${p.funder}`} statusOf={(p) => p.status} dateOf={(p) => p.startDate}>
{(visible) => (
<table className="w-full min-w-[62rem] text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
            <tr>
              <th className="px-4 py-2.5 font-medium">Project</th>
              <th className="px-4 py-2.5 font-medium">Funder</th>
              <th className="px-4 py-2.5 font-medium">Farmers contracted</th>
              <th className="px-4 py-2.5 font-medium">Farmers recruited</th>
              <th className="px-4 py-2.5 font-medium">Dropped out</th>
              <th className="px-4 py-2.5 font-medium">Replaced</th>
              <th className="px-4 py-2.5 font-medium">Start date</th>
              <th className="px-4 py-2.5 font-medium">End date</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Flag</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((project) => {
              const flag = projectTrackerFlag(project);
              return (
                <tr key={project.id} className="border-b border-ink/5 last:border-0 align-top">
                  <td className="px-4 py-3 font-medium text-ink">{project.project}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.funder}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.contracted}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.recruited}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.droppedOut}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.replaced}</td>
                  <td className="px-4 py-3 text-ink-soft/60">{formatDate(project.startDate)}</td>
                  <td className="px-4 py-3 text-ink-soft/60">{formatDate(project.endDate)}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.status}</td>
                  <td className="px-4 py-3 text-xs">
                    {flag ? (
                      <span className="rounded-full border border-butter-dark bg-butter/30 px-2 py-1 text-ink">
                        {flag}
                      </span>
                    ) : (
                      <span className="text-ink-soft/40">None</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
)}
</FilteredTable>
      </div>
    </div>
  );
}
