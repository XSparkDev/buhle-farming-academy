import { TextField, NumberField } from "./RegisterFields";
import { blankTrackedProject, projectTrackerFlag, type TrackedProject } from "../../data/projectTracker";

/** Editable dummy tracker for the BD submission modal step. Rows stay in
 *  demo state and never feed validation, KPIs or section coverage. */
export function ProjectTrackerEditor({
  projects,
  onChange,
}: {
  projects: TrackedProject[];
  onChange: (projects: TrackedProject[]) => void;
}) {
  const patch = (id: string, value: Partial<TrackedProject>) =>
    onChange(projects.map((p) => (p.id === id ? { ...p, ...value } : p)));

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-dashed border-ink/20 bg-white/40 px-4 py-3">
        <p className="text-sm font-semibold text-ink">Project Tracker</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft/50">
          Demo - requirements to be confirmed with the client. This step is kept in this demo session only and does not
          affect KPIs, validation or submission progress.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {projects.map((project) => {
          const flag = projectTrackerFlag(project);
          return (
            <div key={project.id} className="flex flex-col gap-2 rounded-xl border border-ink/10 bg-white p-3">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onChange(projects.filter((p) => p.id !== project.id))}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <TextField label="Project" value={project.project} onChange={(v) => patch(project.id, { project: v })} />
                <TextField label="Funder" value={project.funder} onChange={(v) => patch(project.id, { funder: v })} />
                <TextField
                  label="Status"
                  value={project.status}
                  onChange={(v) => patch(project.id, { status: v })}
                />
                <NumberField
                  label="Farmers contracted"
                  value={project.contracted}
                  onChange={(v) => patch(project.id, { contracted: v ?? 0 })}
                />
                <NumberField
                  label="Farmers recruited"
                  value={project.recruited}
                  onChange={(v) => patch(project.id, { recruited: v ?? 0 })}
                />
                <NumberField
                  label="Dropped out"
                  value={project.droppedOut}
                  onChange={(v) => patch(project.id, { droppedOut: v ?? 0 })}
                />
                <NumberField
                  label="Replaced"
                  value={project.replaced}
                  onChange={(v) => patch(project.id, { replaced: v ?? 0 })}
                />
                <TextField
                  label="Start date"
                  type="date"
                  value={project.startDate}
                  onChange={(v) => patch(project.id, { startDate: v })}
                />
                <TextField
                  label="End date"
                  type="date"
                  value={project.endDate}
                  onChange={(v) => patch(project.id, { endDate: v })}
                />
              </div>
              {flag && <p className="text-[11px] font-semibold text-butter-dark">{flag}</p>}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onChange([...projects, blankTrackedProject()])}
        className="self-start rounded-xl border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-ink/5"
      >
        + Add project
      </button>
      <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
    </div>
  );
}

/** Read-only dummy Project Tracker, reused on Farmer Support and in the BD
 *  Active Projects section. The figures are examples, not submitted KPIs. */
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
            {projects.map((project) => {
              const flag = projectTrackerFlag(project);
              return (
                <tr key={project.id} className="border-b border-ink/5 last:border-0 align-top">
                  <td className="px-4 py-3 font-medium text-ink">{project.project}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.funder}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.contracted}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.recruited}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.droppedOut}</td>
                  <td className="px-4 py-3 text-ink-soft/70">{project.replaced}</td>
                  <td className="px-4 py-3 text-ink-soft/60">{project.startDate}</td>
                  <td className="px-4 py-3 text-ink-soft/60">{project.endDate}</td>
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
      </div>
    </div>
  );
}
