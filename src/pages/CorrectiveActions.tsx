import { useState } from "react";
import { useLiveRisks } from "../data/useLiveKpis";
import { saveActionStatus } from "../data/storage";
import { useCorrectiveActions } from "../data/useCorrectiveActions";
import { useAuth } from "../auth/AuthContext";
import { canUpdateAction } from "../auth/permissions";
import type { ActionStatus } from "../types";

// Next step for each status. Overdue work is finished by marking it completed.
const NEXT: Partial<Record<ActionStatus, { to: ActionStatus; label: string }>> = {
  Open: { to: "In Progress", label: "Start →" },
  "In Progress": { to: "Completed", label: "Mark completed" },
  Overdue: { to: "Completed", label: "Mark completed" },
};

const statusStyles: Record<ActionStatus, string> = {
  Open: "bg-ink/5 text-ink-soft/70",
  "In Progress": "bg-butter/40 text-ink",
  Completed: "bg-emerald-100 text-emerald-700",
  Overdue: "bg-ink text-butter",
  Cancelled: "bg-ink/5 text-ink-soft/30 line-through",
};

export function CorrectiveActions() {
  const { user } = useAuth();
  const actions = useCorrectiveActions();
  const riskMap = new Map(useLiveRisks().map((r) => [r.id, r]));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function advance(id: string, to: ActionStatus) {
    setBusy(id);
    setError(null);
    const err = await saveActionStatus(id, to);
    setBusy(null);
    if (err) setError(`Could not update the action: ${err}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Corrective Actions</h1>
        <p className="text-sm text-ink-soft/60">Actions raised against Amber/Red risks, tracked to resolution.</p>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}

      <div className="card-surface overflow-x-auto rounded-3xl border border-ink/10 shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
            <tr>
              <th className="px-4 py-2.5 font-medium">Linked Risk</th>
              <th className="px-4 py-2.5 font-medium">Action</th>
              <th className="px-4 py-2.5 font-medium">Owner</th>
              <th className="px-4 py-2.5 font-medium">Due</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {actions.map((a) => {
              const risk = riskMap.get(a.riskId);
              return (
                <tr key={a.id} className="border-b border-ink/5 last:border-0 align-top">
                  <td className="px-4 py-3 text-ink-soft/80">{risk?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-soft/80">{a.description}</td>
                  <td className="px-4 py-3 text-ink-soft/60">{a.owner}</td>
                  <td className="px-4 py-3 text-ink-soft/60">{new Date(a.dueDate).toLocaleDateString("en-ZA")}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[a.status]}`}>
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const next = NEXT[a.status];
                      if (!next) return null;
                      if (!user || !canUpdateAction(user.roles, a.departmentRole)) {
                        return <span className="text-xs text-ink-soft/40">View only</span>;
                      }
                      return (
                        <button
                          onClick={() => advance(a.id, next.to)}
                          disabled={busy === a.id}
                          className="whitespace-nowrap text-xs font-semibold text-ink hover:underline disabled:opacity-40"
                        >
                          {busy === a.id ? "Saving…" : next.label}
                        </button>
                      );
                    })()}
                  </td>
                </tr>
              );
            })}
            {actions.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-sm text-ink-soft/40">
                  No corrective actions have been raised yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-soft/40">
        Status changes are saved for everyone and recorded in an audit trail (who changed what, when). Each
        department updates its own actions; Executive and Administrator can update any.
      </p>
    </div>
  );
}
