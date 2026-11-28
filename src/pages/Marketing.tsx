import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { DepartmentFigures } from "../components/dashboard/DepartmentFigures";

export function Marketing() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Marketing" description="Enquiries, conversion, campaigns and stakeholder engagement." />
      <DepartmentFigures department="Marketing" />
    </div>
  );
}
