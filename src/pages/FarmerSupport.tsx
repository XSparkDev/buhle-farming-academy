import { useState } from "react";
import { ProjectTracker } from "../components/dashboard/ProjectTracker";
import { DEFAULT_TRACKED_PROJECTS } from "../data/projectTracker";

export function FarmerSupport() {
  // Local state only: no submission pipeline, no KPIs and no persistence.
  const [projects] = useState(DEFAULT_TRACKED_PROJECTS);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Farmer Support</h1>
        <p className="mt-1 text-sm text-ink-soft/60">
          A demo space for farmer support projects and their funder reporting.
        </p>
      </div>
      <ProjectTracker projects={projects} />
    </div>
  );
}
