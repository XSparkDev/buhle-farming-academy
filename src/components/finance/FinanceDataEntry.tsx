import { useAuth } from "../../auth/AuthContext";
import { periodProblem } from "../../data/dates";
import { useState } from "react";
import {
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  loadFinanceEntries,
  saveFinanceEntries,
  resetFinanceEntries,
  computeBudgetVariances,
  computeMonthlyTotals,
  computeOwnGeneratedIncomeRatio,
  FINANCE_KPI_DEFINITIONS,
  type FinanceCategoryEntry,
  type FinanceEntryType,
} from "../../data/financeStore";

const emptyEntry = (): Omit<FinanceCategoryEntry, "id"> => ({
  period: "",
  type: "income",
  category: INCOME_CATEGORIES[0],
  budgetAmount: 0,
  actualAmount: 0,
});

function fmtR(n: number) {
  return `R${Math.round(n).toLocaleString("en-ZA")}`;
}

export function FinanceDataEntry() {
  const { user } = useAuth();
  const isAdmin = !!user?.roles.includes("admin");
  const [entries, setEntries] = useState<FinanceCategoryEntry[]>(() => loadFinanceEntries());
  const [form, setForm] = useState(emptyEntry());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const periods = Array.from(new Set(entries.map((e) => e.period))).sort();
  const latestPeriod = periods[periods.length - 1];
  const variances = latestPeriod ? computeBudgetVariances(entries, latestPeriod) : [];
  const totals = computeMonthlyTotals(entries);
  const ownIncome = computeOwnGeneratedIncomeRatio(totals);
  const ragKpis = FINANCE_KPI_DEFINITIONS.filter((d) => d.hasConfiguredThreshold);

  function persist(next: FinanceCategoryEntry[]) {
    setEntries(next);
    saveFinanceEntries(next);
  }

  function resetForm() {
    setForm(emptyEntry());
    setEditingId(null);
    setError(null);
  }

  function categoriesFor(type: FinanceEntryType) {
    return type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  }

  function submit() {
    const badPeriod = periodProblem(form.period, "month");
    if (badPeriod) return setError(badPeriod);
    if (!Number.isFinite(form.budgetAmount) || !Number.isFinite(form.actualAmount)) return setError("Amounts must be numbers.");
    if (form.budgetAmount < 0) return setError("Budget amount cannot be negative.");
    if (form.actualAmount < 0) return setError("Actual amount cannot be negative.");
    const duplicate = entries.some(
      (e) => e.id !== editingId && e.period === form.period && e.type === form.type && e.category === form.category
    );
    if (duplicate) return setError("An entry for this period/type/category already exists — edit it instead.");
    setError(null);

    if (editingId) {
      persist(entries.map((e) => (e.id === editingId ? { ...form, id: editingId } : e)));
    } else {
      persist([...entries, { ...form, id: `f-${Date.now()}` }]);
    }
    resetForm();
  }

  function edit(entry: FinanceCategoryEntry) {
    setEditingId(entry.id);
    setForm({ ...entry });
    setError(null);
  }

  function remove(id: string) {
    persist(entries.filter((e) => e.id !== id));
    if (editingId === id) resetForm();
  }

  function handleResetAll() {
    if (!isAdmin) return;
    if (!window.confirm("Reset Finance demonstration data back to the original sample dataset? This replaces the shared Finance data for everyone and discards all changes.")) return;
    persist(resetFinanceEntries());
    resetForm();
  }

  const inputCls = "w-full rounded-full border border-ink/10 bg-white px-3 py-1.5 text-sm text-ink";
  const labelCls = "mb-1 block text-xs font-medium text-ink-soft/60";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft/50">Finance Data Entry</h2>
          <p className="mt-1 text-xs text-ink-soft/40">
            Feeds Total Revenue, Operating Surplus/Deficit, Donor Funding Secured and Accumulated Cash Flow
            Position above. Categories mirror the Budget Monitor structure. Changes are saved to the shared
            database and are visible to everyone with Finance access.
          </p>
        </div>
        {/* Replaces everyone's shared data, so only administrators get it. */}
        {isAdmin && (
          <button
            onClick={handleResetAll}
            className="shrink-0 rounded-full border border-ink/10 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-ink-soft/70 hover:bg-white"
          >
            Reset Demo Data
          </button>
        )}
      </div>

      <section className="rounded-3xl bg-ink p-5 text-white shadow-sm">
        <h3 className="mb-1 text-sm font-semibold">Own-Generated Income Ratio — No Source Target Configured</h3>
        <p className="mb-2 text-xs text-white/40">
          (Sales + Training + Other Income) ÷ Total Income — addresses donor/grant dependency, per [BM] Summary
          sheet's own "Total Own Generated Income" vs "TOTAL INCOME" split. No source or standard target exists.
        </p>
        <div className="flex items-baseline justify-between gap-2 rounded-xl bg-white/5 px-3 py-2">
          <span className="text-sm font-medium text-white/90">{ownIncome.period || "—"}</span>
          <span className="text-sm font-semibold text-butter">{ownIncome.ratio}% own-generated</span>
        </div>
      </section>

      <section className="card-surface rounded-3xl border border-ink/10 p-5 shadow-sm">
        <h3 className="mb-1 text-sm font-semibold text-ink">RAG Threshold Provenance</h3>
        <p className="mb-3 text-xs text-ink-soft/40">
          Every Green/Amber/Red Finance KPI, showing exactly which boundary is derived live from the currently
          stored budget data ("budget-derived") vs a reasonable extension added only for a graduated Amber band
          ("implementation-default") — never presented as if the organisation specified it.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-ink/10">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink/10 bg-ink/[0.03] uppercase text-ink-soft/40">
              <tr>
                <th className="px-3 py-2 font-medium">KPI</th>
                <th className="px-3 py-2 font-medium">Target</th>
                <th className="px-3 py-2 font-medium">Green Threshold Source</th>
                <th className="px-3 py-2 font-medium">Amber Threshold Source</th>
              </tr>
            </thead>
            <tbody>
              {ragKpis.map((d) => (
                <tr key={d.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-3 py-2 font-medium text-ink">{d.name}</td>
                  <td className="px-3 py-2 text-ink-soft/60">{d.target}</td>
                  <td className={`px-3 py-2 ${d.greenThresholdSource === "budget-derived" || d.greenThresholdSource === "organisation-source" ? "text-emerald-600 font-medium" : "text-ink-soft/60"}`}>
                    {d.greenThresholdSource}
                  </td>
                  <td className={`px-3 py-2 ${d.amberThresholdSource === "budget-derived" || d.amberThresholdSource === "organisation-source" ? "text-emerald-600 font-medium" : "text-amber-600"}`}>
                    {d.amberThresholdSource}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {variances.length > 0 && (
        <section className="rounded-3xl bg-ink p-5 text-white shadow-sm">
          <h3 className="mb-3 text-sm font-semibold">
            Budget Variance Alerts — {latestPeriod}
            <span className="ml-2 font-normal text-white/50">(income below budget / expenses above budget)</span>
          </h3>
          <div className="flex flex-col gap-1.5">
            {variances.map((v) => (
              <div key={`${v.type}-${v.category}`} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-sm">
                <span className="text-white/90">
                  {v.category} <span className="text-white/40">({v.type === "income" ? "income shortfall" : "expense overspend"})</span>
                </span>
                <span className={`font-semibold ${v.type === "income" ? "text-rose-300" : "text-amber-300"}`}>
                  {v.varianceAmount > 0 ? "+" : ""}{fmtR(v.varianceAmount)} ({v.variancePct.toFixed(1)}%)
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card-surface rounded-3xl border border-ink/10 p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-ink">Category Entries</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={labelCls}>Period (YYYY-MM)</label>
            <input className={inputCls} placeholder="2026-09" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Type</label>
            <select
              className={inputCls}
              value={form.type}
              onChange={(e) => {
                const type = e.target.value as FinanceEntryType;
                setForm({ ...form, type, category: categoriesFor(type)[0] });
              }}
            >
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>Category</label>
            <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {categoriesFor(form.type).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Budget (R)</label>
            <input type="number" min={0} className={inputCls} value={form.budgetAmount} onChange={(e) => setForm({ ...form, budgetAmount: Number(e.target.value) })} />
          </div>
          <div>
            <label className={labelCls}>Actual (R)</label>
            <input type="number" min={0} className={inputCls} value={form.actualAmount} onChange={(e) => setForm({ ...form, actualAmount: Number(e.target.value) })} />
          </div>
        </div>
        {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
        <div className="mt-3 flex gap-2">
          <button onClick={submit} className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft">
            {editingId ? "Save Changes" : "Add Entry"}
          </button>
          {editingId && (
            <button onClick={resetForm} className="rounded-full border border-ink/10 bg-white px-4 py-1.5 text-xs font-semibold text-ink-soft/70">
              Cancel
            </button>
          )}
        </div>

        <div className="mt-4 max-h-96 overflow-y-auto rounded-2xl border border-ink/10">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
              <tr>
                <th className="px-3 py-2 font-medium">Period</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Category</th>
                <th className="px-3 py-2 font-medium">Budget</th>
                <th className="px-3 py-2 font-medium">Actual</th>
                <th className="px-3 py-2 font-medium">Variance</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {[...entries]
                .sort((a, b) => b.period.localeCompare(a.period) || a.type.localeCompare(b.type) || a.category.localeCompare(b.category))
                .map((e) => {
                  const variance = e.actualAmount - e.budgetAmount;
                  const bad = (e.type === "income" && variance < 0) || (e.type === "expense" && variance > 0);
                  return (
                    <tr key={e.id} className="border-b border-ink/5 last:border-0">
                      <td className="px-3 py-2 font-medium text-ink">{e.period}</td>
                      <td className="px-3 py-2 capitalize text-ink-soft/70">{e.type}</td>
                      <td className="px-3 py-2 text-ink-soft/70">{e.category}</td>
                      <td className="px-3 py-2 text-ink-soft/60">{fmtR(e.budgetAmount)}</td>
                      <td className="px-3 py-2 text-ink-soft/60">{fmtR(e.actualAmount)}</td>
                      <td className={`px-3 py-2 font-medium ${bad ? "text-rose-500" : "text-emerald-600"}`}>
                        {variance > 0 ? "+" : ""}{fmtR(variance)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button onClick={() => edit(e)} className="mr-2 text-xs font-semibold text-ink hover:underline">Edit</button>
                        <button onClick={() => remove(e.id)} className="text-xs font-semibold text-rose-500 hover:underline">Delete</button>
                      </td>
                    </tr>
                  );
                })}
              {entries.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-4 text-center text-ink-soft/40">No entries recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
