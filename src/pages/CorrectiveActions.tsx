import { useState, type FormEvent } from "react";
import { useLiveRisks } from "../data/useLiveKpis";
import { createAction, saveActionStatus } from "../data/storage";
import { todayIso } from "../data/dates";
import { useCorrectiveActions } from "../data/useCorrectiveActions";
import { useAuth } from "../auth/AuthContext";
import { canUpdateAction } from "../auth/permissions";
import type { ActionStatus, Risk, Role } from "../types";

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
  const risks = useLiveRisks();
  const riskMap = new Map(risks.map((r) => [r.id, r]));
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

      {user && <NewActionForm roles={user.roles} risks={risks} />}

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

// Department roles and the department each one belongs to.
const DEPARTMENTS: { role: Role; name: Risk["department"] }[] = [
  { role: "finance", name: "Finance" },
  { role: "operations", name: "Operations" },
  { role: "farm", name: "Commercial Farming" },
  { role: "hr", name: "Human Resources" },
  { role: "marketing", name: "Marketing" },
  { role: "alumni", name: "Alumni" },
];

/** "+ Raise an action": a department raises actions for itself; executive/admin for any
 * department (the database enforces the same rule). New actions start as Open. */
function NewActionForm({ roles, risks }: { roles: Role[]; risks: Risk[] }) {
  const allowed = roles.some((r) => r === "executive" || r === "admin")
    ? DEPARTMENTS
    : DEPARTMENTS.filter((d) => roles.includes(d.role));
  const blank = { department: (allowed[0]?.role ?? "") as string, riskId: "", description: "", owner: "", dueDate: "" };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  if (!allowed.length) return null;

  const deptName = allowed.find((d) => d.role === form.department)?.name;
  const deptRisks = risks.filter((r) => r.department === deptName);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.description.trim().length < 5) return setError("Describe the action (at least 5 characters).");
    if (form.owner.trim().length < 2) return setError("Enter who owns the action, e.g. Farm Manager.");
    if (!form.dueDate) return setError("Choose a due date.");
    if (form.dueDate < todayIso()) return setError("The due date cannot be in the past.");
    setSaving(true);
    const err = await createAction({
      riskId: form.riskId || "none", departmentRole: form.department as Role,
      description: form.description, owner: form.owner, dueDate: form.dueDate,
    });
    setSaving(false);
    if (err) return setError(err);
    setForm(blank);
    setError(null);
    setOpen(false);
    setDone(true);
  }

  const inputCls = "w-full rounded-full border border-ink/10 bg-white px-3 py-2 text-sm text-ink";
  const labelCls = "flex flex-col gap-1 text-xs text-ink-soft/70";

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => { setOpen(true); setDone(false); }}
          className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-butter hover:bg-ink-soft"
        >
          + Raise an action
        </button>
        {done && <span role="status" className="text-sm text-emerald-700">Action raised. It appears in the list below as Open.</span>}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card-surface flex flex-col gap-4 rounded-3xl border border-ink/10 p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-ink">Raise a corrective action</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Department
          <select className={inputCls} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value, riskId: "" })}>
            {allowed.map((d) => <option key={d.role} value={d.role}>{d.name}</option>)}
          </select>
        </label>
        <label className={labelCls}>
          Linked risk
          <select className={inputCls} value={form.riskId} onChange={(e) => setForm({ ...form, riskId: e.target.value })}>
            <option value="">Not linked to a current risk</option>
            {deptRisks.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
      </div>
      <label className={labelCls}>
        What will be done
        <textarea
          className="min-h-20 w-full rounded-2xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink"
          maxLength={500}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Owner
          <input className={inputCls} maxLength={100} placeholder="e.g. Farm Manager" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
        </label>
        <label className={labelCls}>
          Due date
          <input type="date" className={inputCls} min={todayIso()} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
        </label>
      </div>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
          {saving ? "Saving…" : "Raise action"}
        </button>
        <button type="button" className="px-2 text-sm text-ink-soft/60 underline" onClick={() => { setOpen(false); setForm(blank); setError(null); }}>
          Cancel
        </button>
      </div>
    </form>
  );
}
