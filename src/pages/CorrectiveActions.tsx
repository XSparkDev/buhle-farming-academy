import { useEffect, useRef } from "react";
import { useDataStore } from "../data/DataStoreContext";
import { useAuth } from "../auth/AuthContext";
import { departmentFilter, visibleDepartments } from "../auth/permissions";
import { useToast } from "../components/common/ToastContext";
import { RegisterFilterBar } from "../components/dashboard/RegisterFilterBar";
import { useRegisterFilter } from "../components/dashboard/useRegisterFilter";
import { nextActionStep } from "../data/actionFlow";
import type { ActionStatus } from "../types";

const statusStyles: Record<ActionStatus, string> = {
  Open: "bg-ink/5 text-ink-soft/70",
  "In Progress": "bg-butter/40 text-ink",
  Completed: "bg-emerald-100 text-emerald-700",
  Overdue: "bg-ink text-butter",
  Cancelled: "bg-ink/5 text-ink-soft/30 line-through",
};

export function CorrectiveActions() {
  const { risks: allRisks, actions: allActions, advanceActionStatus, undoActionStatus } = useDataStore();
  const { user } = useAuth();
  const canSee = departmentFilter(user);
  const restricted = visibleDepartments(user) !== null;
  const risks = allRisks.filter((r) => canSee(r.department));
  // An action belongs to its risk's department.
  const riskIds = new Set(risks.map((r) => r.id));
  const actions = restricted ? allActions.filter((a) => riskIds.has(a.riskId)) : allActions;
  const toast = useToast();
  const riskMap = new Map(risks.map((r) => [r.id, r]));
  const registerFilter = useRegisterFilter(actions, {
    searchKeys: ["description", "owner"],
    statusKey: "status",
    ownerKey: "owner",
    dateKey: "dueDate",
  });

  // The confirmation outlives this render, so Undo calls the newest store.
  const undoLatest = useRef(undoActionStatus);
  useEffect(() => {
    undoLatest.current = undoActionStatus;
  });

  function handleAdvance(actionId: string, from: ActionStatus, riskName: string | undefined) {
    const step = nextActionStep(from);
    if (!step) return;
    advanceActionStatus(actionId);
    // The risk is named because a filter can take the row out of view.
    toast.success(riskName ? `${step.done}: ${riskName}` : step.done, {
      label: "Undo",
      onClick: () => undoLatest.current(actionId, step.to, from),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Corrective Actions</h1>
        <p className="text-sm text-ink-soft/60">
          Actions raised against Amber/Red risks, tracked to resolution - including ones the Early Warning System
          staged automatically when a new risk appeared.
        </p>
      </div>

      <RegisterFilterBar
        filter={registerFilter.filter}
        setFilter={registerFilter.setFilter}
        onClear={registerFilter.clear}
        showing={registerFilter.filtered.length}
        total={actions.length}
        statuses={Array.from(new Set(actions.map((a) => a.status)))}
        owners={Array.from(new Set(actions.map((a) => a.owner)))}
        searchLabel="Search actions"
      />

      <div className="card-surface overflow-x-auto rounded-3xl border border-ink/10 shadow-sm">
        <table className="w-full text-left text-sm max-md:block">
          <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40 max-md:hidden">
            <tr>
              <th className="px-4 py-2.5 font-medium">Linked Risk</th>
              <th className="px-4 py-2.5 font-medium">Action</th>
              <th className="px-4 py-2.5 font-medium">Owner</th>
              <th className="px-4 py-2.5 font-medium">Due</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium"></th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {registerFilter.filtered.map((a) => {
              const risk = riskMap.get(a.riskId);
              const step = nextActionStep(a.status);
              return (
                <tr
                  key={a.id}
                  className="border-b border-ink/5 last:border-0 align-top max-md:flex max-md:flex-wrap max-md:items-center max-md:py-3"
                >
                  <td className="px-4 py-3 text-ink-soft/80 max-md:w-full max-md:py-1 max-md:font-semibold">
                    {risk?.name ?? "-"}
                    {a.id.startsWith("act-auto-") && (
                      <span className="ml-1.5 rounded-full bg-butter/40 px-2 py-0.5 text-[10px] font-semibold text-ink">
                        Auto-created
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-soft/80 max-md:w-full max-md:py-1">{a.description}</td>
                  <td className="px-4 py-3 text-ink-soft/60 max-md:py-1 max-md:pr-0">{a.owner}</td>
                  <td className="px-4 py-3 text-ink-soft/60 max-md:py-1 max-md:pl-2">
                    <span className="md:hidden">· Due </span>
                    {new Date(a.dueDate).toLocaleDateString("en-ZA")}
                  </td>
                  <td className="px-4 py-3 max-md:w-1/2 max-md:py-2">
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[a.status]}`}>
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 max-md:flex max-md:w-1/2 max-md:justify-end max-md:py-2">
                    {step && (
                      <button
                        type="button"
                        onClick={() => handleAdvance(a.id, a.status, risk?.name)}
                        className="whitespace-nowrap rounded-full border border-ink/15 bg-white px-3 py-1 text-xs font-semibold text-ink hover:bg-ink hover:text-butter max-md:px-4 max-md:py-2"
                      >
                        {step.label}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-soft/40">
        MVP note: status changes here are in-memory for demonstration. Production build persists to the database
        with a full audit trail (who changed what, when).
      </p>
    </div>
  );
}
