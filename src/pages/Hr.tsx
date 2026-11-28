import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { HrDataEntry } from "../components/hr/HrDataEntry";
import { HrKpiExtras } from "../components/hr/HrKpiExtras";
import { ReadOnlyGate } from "../components/common/ReadOnlyGate";
import { canWriteHrData } from "../auth/permissions";

export function Hr() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Human Resources" description="Attendance, turnover, vacancies and staff performance." />
      <ReadOnlyGate canWrite={canWriteHrData}><HrDataEntry /></ReadOnlyGate>
      <ReadOnlyGate canWrite={canWriteHrData}><HrKpiExtras /></ReadOnlyGate>
    </div>
  );
}
