import { useState } from "react";
import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { ProjectTracker } from "../components/dashboard/ProjectTracker";
import { DEFAULT_TRACKED_PROJECTS } from "../data/projectTracker";

export function Farming() {
  // Demo tracker data only: not part of the submission pipeline or any KPI.
  const [projects] = useState(DEFAULT_TRACKED_PROJECTS);
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard
        department="Commercial Farming"
        description="Farmer Support projects, livestock, resources and commercial performance."
      />
      <ProjectTracker projects={projects} />
    </div>
  );
}
