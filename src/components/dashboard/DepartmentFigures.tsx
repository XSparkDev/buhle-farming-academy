import { useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { canWriteDepartmentFigures } from "../../auth/permissions";
import { DEPT_KPIS, type DeptKpiDef } from "../../data/departmentKpis";
import { entryPeriodProblem, formatAnyPeriod, periodExample } from "../../data/dates";
import { DEMO_KPIS } from "../../data/demoData";
import { deleteDeptKpiEntry, getDeptKpiEntries, saveDeptKpiEntry, type DeptKpiEntry } from "../../data/storage";
import type { Department } from "../../types";

const inputCls = "w-full rounded-full border border-ink/10 bg-white px-3 py-1.5 text-sm text-ink";
const labelCls = "mb-1 block text-xs font-medium text-ink-soft/60";
const PERIOD_HELP: Record<DeptKpiDef["periodKind"], string> = {
  month: "one figure per month (YYYY-MM)",
  quarter: "one figure per quarter (YYYY-Qn)",
  term: "one figure per term (YYYY-Tn, terms 1–4)",
  week: "one figure per week (YYYY-Www, the ISO week number)",
};

/** "Enter figures" section for a department without its own data-entry forms. */
export function DepartmentFigures({ department }: { department: Department }) {
  const { user } = useAuth();
  const defs = DEPT_KPIS.filter((d) => d.department === department);
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    window.addEventListener("buhle-data-changed", bump);
    return () => window.removeEventListener("buhle-data-changed", bump);
  }, []);
  if (!defs.length || !user) return null;
  const canWrite = canWriteDepartmentFigures(user.roles, defs[0].role);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft/50">{department} Data Entry</h2>
        <p className="mt-1 text-xs text-ink-soft/40">
          Feeds the KPI cards above. Saved figures are visible to everyone straight away.
        </p>
      </div>
      {!canWrite && (
        <p role="note" className="rounded-2xl border border-ink/10 bg-ink/[0.03] px-3 py-2 text-xs text-ink-soft/70">
          View only — your role can see these figures but not change them.
        </p>
      )}
      {defs.map((d) => (
        <KpiFigures key={d.kpiId} def={d} canWrite={canWrite} />
      ))}
    </div>
  );
}

function KpiFigures({ def, canWrite }: { def: DeptKpiDef; canWrite: boolean }) {
  const kpi = DEMO_KPIS.find((k) => k.id === def.kpiId);
  const rows = getDeptKpiEntries()
    .filter((e) => e.kpiId === def.kpiId)
    .sort((a, b) => b.period.localeCompare(a.period));
  const empty = { period: "", value: "", notes: "" };
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function reset() {
    setForm(empty);
    setEditingId(null);
    setError(null);
  }

  async function submit() {
    const period = form.period.trim();
    const badPeriod = entryPeriodProblem(period, def.periodKind);
    if (badPeriod) return setError(badPeriod);
    if (form.value.trim() === "" || !Number.isFinite(Number(form.value))) return setError(`${def.valueLabel} must be a number.`);
    const value = Number(form.value);
    if (value < 0) return setError(`${def.valueLabel} cannot be negative.`);
    if (def.isPercent && value > 100) return setError(`${def.valueLabel} must be between 0 and 100.`);
    if (!editingId && rows.some((r) => r.period === period)) return setError("A figure for this period already exists — edit it instead.");
    setSaving(true);
    const err = await saveDeptKpiEntry({ id: editingId ?? undefined, kpiId: def.kpiId, department: def.role, period, value, notes: form.notes });
    setSaving(false);
    if (err) return setError(err);
    reset();
  }

  function edit(r: DeptKpiEntry) {
    setEditingId(r.id);
    setForm({ period: r.period, value: String(r.value), notes: r.notes ?? "" });
    setError(null);
  }

  async function remove(r: DeptKpiEntry) {
    if (!window.confirm(`Delete the ${formatAnyPeriod(r.period)} figure for ${kpi?.name}? This cannot be undone.`)) return;
    const err = await deleteDeptKpiEntry(r.id);
    if (err) setError(err);
    else if (editingId === r.id) reset();
  }

  return (
    <section className="card-surface rounded-3xl border border-ink/10 p-5 shadow-sm">
      <h3 className="mb-1 text-sm font-semibold text-ink">{kpi?.name}</h3>
      <p className="mb-3 text-xs text-ink-soft/40">
        {PERIOD_HELP[def.periodKind]}. Target {kpi?.lowerIsBetter ? "at most" : "at least"} {kpi?.target}
        {def.isPercent ? "%" : ""}.
      </p>
      {canWrite && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Period</label>
              <input className={inputCls} placeholder={periodExample(def.periodKind)} value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>{def.valueLabel}</label>
              <input type="number" min={0} className={inputCls} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Notes (optional)</label>
              <input className={inputCls} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={submit} disabled={saving} className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft disabled:opacity-50">
              {saving ? "Saving…" : editingId ? "Save Changes" : "Add Entry"}
            </button>
            {editingId && (
              <button onClick={reset} className="rounded-full border border-ink/10 bg-white px-4 py-1.5 text-xs font-semibold text-ink-soft/70">
                Cancel
              </button>
            )}
          </div>
        </>
      )}
      <div className="mt-4 overflow-x-auto rounded-2xl border border-ink/10">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
            <tr>
              <th className="px-3 py-2 font-medium">Period</th>
              <th className="px-3 py-2 font-medium">{def.valueLabel}</th>
              <th className="px-3 py-2 font-medium">Notes</th>
              <th className="px-3 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-ink/5 last:border-0">
                <td className="px-3 py-2 text-ink-soft/70">{formatAnyPeriod(r.period)}</td>
                <td className="px-3 py-2 text-ink-soft/70">{r.value.toLocaleString("en-ZA")}{def.isPercent ? "%" : ""}</td>
                <td className="px-3 py-2 text-ink-soft/50">{r.notes ?? ""}</td>
                <td className="px-3 py-2 text-right">
                  {canWrite && (
                    <>
                      <button onClick={() => edit(r)} className="mr-2 text-xs font-semibold text-ink hover:underline">Edit</button>
                      <button onClick={() => remove(r)} className="text-xs font-semibold text-rose-500 hover:underline">Delete</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="px-3 py-4 text-center text-ink-soft/40">No figures entered yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
