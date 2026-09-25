import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { HrDataEntry } from "../components/hr/HrDataEntry";
import { HrKpiExtras } from "../components/hr/HrKpiExtras";

export function Hr() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Human Resources" description="Attendance, turnover, vacancies and staff performance." />
      <HrDataEntry />
      <HrKpiExtras />
    </div>
  );
}
