import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { DepartmentFigures } from "../components/dashboard/DepartmentFigures";

export function Farming() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Commercial Farming" description="Production, livestock, resources and commercial performance." />
      <DepartmentFigures department="Commercial Farming" />
    </div>
  );
}
