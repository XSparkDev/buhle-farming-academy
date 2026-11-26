import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { ProjectTracker } from "../components/dashboard/ProjectTracker";
import { useDataStore } from "../data/DataStoreContext";

export function Farming() {
  // Shared demo tracker data: not part of the submission pipeline or any KPI.
  const { trackedProjects } = useDataStore();
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard
        department="Commercial Farming"
        description="Farmer Support projects, livestock, resources and commercial performance."
      />
      <ProjectTracker projects={trackedProjects} />
    </div>
  );
}
