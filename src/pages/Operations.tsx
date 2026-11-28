import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { DepartmentFigures } from "../components/dashboard/DepartmentFigures";

export function Operations() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Operations" description="Enrolment, attendance, training delivery and completion." />
      <DepartmentFigures department="Operations" />
    </div>
  );
}
