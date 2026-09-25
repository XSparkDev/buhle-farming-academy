import { DepartmentDashboard } from "../components/dashboard/DepartmentDashboard";
import { FinanceDataEntry } from "../components/finance/FinanceDataEntry";

export function Finance() {
  return (
    <div className="flex flex-col gap-8">
      <DepartmentDashboard department="Finance" description="Revenue, expenditure, cash flow and financial risk." />
      <FinanceDataEntry />
    </div>
  );
}
