import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { DepartmentFigures } from "../components/dashboard/DepartmentFigures";

export function Alumni() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Alumni" description="Graduate employment, business sustainability and engagement." />
      <DepartmentFigures department="Alumni" />
    </div>
  );
}
