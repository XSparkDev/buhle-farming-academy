import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { departmentFilter } from "../auth/permissions";
import { useAuth } from "../auth/AuthContext";
import { useDataStore } from "../data/DataStoreContext";
import { StatusBadge } from "../components/kpi/StatusBadge";
import { SelectChevron } from "../components/common/SelectChevron";
import { departmentDisplayName } from "../data/masterData";
import { RegisterFilterBar } from "../components/dashboard/RegisterFilterBar";
import { useRegisterFilter } from "../components/dashboard/useRegisterFilter";
import type { Department, RiskCategory, RiskLevel } from "../types";

type DepartmentFilter = Department | "all" | "mine";

/** The two departments Zamo heads. Her view starts here so absenteeism and
 *  other departments' risks do not dominate the page. */
const MY_DEPARTMENTS: Department[] = ["Business Development", "Marketing"];

const LEVELS: RiskLevel[] = ["red", "amber", "green"];
const levelTitle: Record<RiskLevel, string> = { red: "Critical Risks", amber: "Emerging Risks", green: "Monitoring / Resolved" };

export function RiskCentre() {
  const { risks: storeRisks } = useDataStore();
  const { user } = useAuth();
  const canSee = departmentFilter(user);
  const allRisks = storeRisks.filter((r) => canSee(r.department));
  const [params] = useSearchParams();
  // A dashboard card links here already filtered to its own department.
  const asked = params.get("department");
  const isCombinedRole = user?.role === "business_development_marketing";
  // Derived from the role until she picks a filter herself. No effect is
  // needed, so the first render already shows her departments and a later
  // login change is reflected without a cascading update.
  const [departmentChoice, setDepartmentChoice] = useState<DepartmentFilter | null>(null);
  const linked = asked && canSee(asked) ? (asked as Department) : null;
  const department = departmentChoice ?? linked ?? (isCombinedRole ? "mine" : "all");
  const [category, setCategory] = useState<RiskCategory | "all">("all");

  // The department a card linked to is listed even when it has no risk.
  const departments = Array.from(
    new Set([...allRisks.map((r) => r.department), ...(department === "all" || department === "mine" ? [] : [department])])
  ) as Department[];
  const categories = Array.from(new Set(allRisks.map((r) => r.category))) as RiskCategory[];

  const filtered = allRisks.filter((r) => {
    const matchesDepartment =
      department === "all" ||
      (department === "mine" ? MY_DEPARTMENTS.includes(r.department) : r.department === department);
    return matchesDepartment && (category === "all" || r.category === category);
  });
  const registerFilter = useRegisterFilter(filtered, {
    searchKeys: ["name", "description"],
    statusKey: "status",
    ownerKey: "owner",
    dateKey: "dateDetected",
  });
  const visible = registerFilter.filtered;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Early Warning / Risk Centre</h1>
        <p className="text-sm text-ink-soft/60">
          Risk detection → classification → explanation → notification → escalation → corrective action.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <select
            className="whitespace-nowrap appearance-none rounded-full bg-ink py-2 pl-7 pr-10 text-sm font-semibold text-butter hover:bg-ink-soft"
            value={department}
            onChange={(e) => setDepartmentChoice(e.target.value as DepartmentFilter)}
          >
            {isCombinedRole && <option value="mine">My departments</option>}
            <option value="all">{isCombinedRole ? "All departments" : "All Departments"}</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {departmentDisplayName(d)}
              </option>
            ))}
          </select>
          <SelectChevron />
        </div>
        <div className="relative">
          <select
            className="whitespace-nowrap appearance-none rounded-full bg-ink py-2 pl-7 pr-10 text-sm font-semibold text-butter hover:bg-ink-soft"
            value={category}
            onChange={(e) => setCategory(e.target.value as RiskCategory | "all")}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <SelectChevron />
        </div>
      </div>

      <RegisterFilterBar
        filter={registerFilter.filter}
        setFilter={registerFilter.setFilter}
        onClear={registerFilter.clear}
        showing={visible.length}
        total={filtered.length}
        statuses={Array.from(new Set(filtered.map((r) => r.status)))}
        owners={Array.from(new Set(filtered.map((r) => r.owner).filter(Boolean)))}
        searchLabel="Search risks"
      />

      {LEVELS.map((level) => {
        const items = visible.filter((r) => (level === "green" ? r.level === "green" || r.status === "Resolved" : r.level === level && r.status !== "Resolved"));
        return (
          <section key={level}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-soft/50">
              {levelTitle[level]} ({items.length})
            </h2>
            <div className="card-surface overflow-hidden rounded-3xl border border-ink/10 shadow-sm">
              {items.length === 0 ? (
                <p className="p-4 text-sm text-ink-soft/40">None in this category.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Risk</th>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 font-medium">Department</th>
                      <th className="px-4 py-2.5 font-medium">Owner</th>
                      <th className="px-4 py-2.5 font-medium">Detected</th>
                      <th className="px-4 py-2.5 font-medium">Escalation</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r.id} className="border-b border-ink/5 last:border-0 align-top">
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{r.name}</div>
                          <div className="text-xs text-ink-soft/40">{r.description}</div>
                          <div className="mt-1 text-xs italic text-ink-soft/40">Recommended: {r.recommendedAction}</div>
                        </td>
                        <td className="px-4 py-3 text-ink-soft/70">{r.category}</td>
                        <td className="px-4 py-3 text-ink-soft/70">{departmentDisplayName(r.department)}</td>
                        <td className="px-4 py-3 text-ink-soft/70">{r.owner}</td>
                        <td className="px-4 py-3 text-ink-soft/70">{new Date(r.dateDetected).toLocaleDateString("en-ZA")}</td>
                        <td className="px-4 py-3 text-ink-soft/70">{r.escalationLevel}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={r.level} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
