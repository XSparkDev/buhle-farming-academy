import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { FinanceDataEntry } from "../components/finance/FinanceDataEntry";
import { ReadOnlyGate } from "../components/common/ReadOnlyGate";
import { canWriteFinanceData } from "../auth/permissions";

export function Finance() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Finance" description="Revenue, expenditure, cash flow and financial risk." />
      <ReadOnlyGate canWrite={canWriteFinanceData}><FinanceDataEntry /></ReadOnlyGate>
    </div>
  );
}
