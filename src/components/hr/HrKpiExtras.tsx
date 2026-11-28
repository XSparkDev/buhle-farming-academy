import { useEffect, useState } from "react";
import {
  vacancyStore, engagementStore, enpsStore, trainingStore, promotionStore,
  complianceStore, payrollStore, salarySplitStore, benefitsCtcStore,
  benefitsUtilStore, hrRequestStore, hrConfigStore, resetAllHrExtras,
  buildTierBMetrics, KPI_DEFINITIONS,
  type Vacancy, type EngagementSurvey, type EnpsSurvey, type TrainingRecord,
  type PromotionRecord, type PolicyAssessment, type PayrollPeriod,
  type SalarySplitEntry, type BenefitCostEntry, type BenefitEnrollment,
  type HrRequest, type HrConfig,
} from "../../data/hrKpiExtras";
import { loadEmployees } from "../../data/hrStore";
import { periodProblem, todayIso, type PeriodKind } from "../../data/dates";
import { useAuth } from "../../auth/AuthContext";

const inputCls = "w-full rounded-full border border-ink/10 bg-white px-3 py-1.5 text-sm text-ink";
const labelCls = "mb-1 block text-xs font-medium text-ink-soft/60";
const smallBtn = "rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft";
const cancelBtn = "rounded-full border border-ink/10 bg-white px-4 py-1.5 text-xs font-semibold text-ink-soft/70";

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="card-surface rounded-3xl border border-ink/10 p-5 shadow-sm">
      <h3 className="mb-1 text-sm font-semibold text-ink">{title}</h3>
      <p className="mb-3 text-xs text-ink-soft/40">{subtitle}</p>
      {children}
    </section>
  );
}

// --- Vacancies (Time to Fill, Cost per Hire, Offer Acceptance Rate) -------

const emptyVacancy = (): Omit<Vacancy, "id"> => ({
  position: "", openDate: "", status: "Filled", offersExtended: 1, offersAccepted: 1,
  costs: { advertising: 0, agencyFees: 0, jobBoard: 0, assessment: 0, backgroundCheck: 0, technology: 0, events: 0 },
});

function VacancySection() {
  const [items, setItems] = useState<Vacancy[]>(() => vacancyStore.load());
  const [form, setForm] = useState(emptyVacancy());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function persist(next: Vacancy[]) {
    setItems(next);
    vacancyStore.save(next);
  }
  function resetForm() {
    setForm(emptyVacancy());
    setEditingId(null);
    setError(null);
  }
  function submit() {
    if (!form.position.trim()) return setError("Position is required.");
    if (!form.openDate) return setError("Requisition open date is required.");
    if (form.status === "Filled" && !form.offerAcceptedDate) return setError("Offer accepted date is required for a filled vacancy.");
    if (form.offersAccepted > form.offersExtended) return setError("Offers accepted cannot exceed offers extended.");
    if (form.offersExtended < 0 || form.offersAccepted < 0 || Object.values(form.costs).some((c) => !Number.isFinite(c) || c < 0))
      return setError("Offers and costs cannot be negative.");
    if (form.openDate > todayIso()) return setError("Requisition open date cannot be in the future.");
    if (form.offerAcceptedDate && form.offerAcceptedDate < form.openDate) return setError("Offer accepted date cannot be before the open date.");
    setError(null);
    if (editingId) persist(items.map((v) => (v.id === editingId ? { ...form, id: editingId } : v)));
    else persist([...items, { ...form, id: `v-${Date.now()}` }]);
    resetForm();
  }
  function edit(v: Vacancy) {
    setEditingId(v.id);
    setForm({ ...v });
    setError(null);
  }
  function remove(id: string) {
    persist(items.filter((v) => v.id !== id));
    if (editingId === id) resetForm();
  }
  function totalCost(v: Vacancy) {
    const c = v.costs;
    return c.advertising + c.agencyFees + c.jobBoard + c.assessment + c.backgroundCheck + c.technology + c.events;
  }

  return (
    <Section title="Recruitment / Vacancies" subtitle="Feeds Time to Fill, Cost per Hire and Offer Acceptance Rate.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className={labelCls}>Position</label>
          <input className={inputCls} value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
        </div>
        <div>
          <label className={labelCls}>Requisition Open Date</label>
          <input type="date" className={inputCls} value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} />
        </div>
        <div>
          <label className={labelCls}>Offer Accepted Date</label>
          <input type="date" className={inputCls} value={form.offerAcceptedDate ?? ""} onChange={(e) => setForm({ ...form, offerAcceptedDate: e.target.value })} />
        </div>
        <div>
          <label className={labelCls}>Status</label>
          <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Vacancy["status"] })}>
            <option value="Filled">Filled</option>
            <option value="Open">Open</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Offers Extended</label>
          <input type="number" min={0} className={inputCls} value={form.offersExtended} onChange={(e) => setForm({ ...form, offersExtended: Number(e.target.value) })} />
        </div>
        <div>
          <label className={labelCls}>Offers Accepted</label>
          <input type="number" min={0} className={inputCls} value={form.offersAccepted} onChange={(e) => setForm({ ...form, offersAccepted: Number(e.target.value) })} />
        </div>
        <div>
          <label className={labelCls}>Advertising (R)</label>
          <input type="number" min={0} className={inputCls} value={form.costs.advertising} onChange={(e) => setForm({ ...form, costs: { ...form.costs, advertising: Number(e.target.value) } })} />
        </div>
        <div>
          <label className={labelCls}>Agency Fees (R)</label>
          <input type="number" min={0} className={inputCls} value={form.costs.agencyFees} onChange={(e) => setForm({ ...form, costs: { ...form.costs, agencyFees: Number(e.target.value) } })} />
        </div>
        <div>
          <label className={labelCls}>Job Board (R)</label>
          <input type="number" min={0} className={inputCls} value={form.costs.jobBoard} onChange={(e) => setForm({ ...form, costs: { ...form.costs, jobBoard: Number(e.target.value) } })} />
        </div>
        <div>
          <label className={labelCls}>Assessment (R)</label>
          <input type="number" min={0} className={inputCls} value={form.costs.assessment} onChange={(e) => setForm({ ...form, costs: { ...form.costs, assessment: Number(e.target.value) } })} />
        </div>
        <div>
          <label className={labelCls}>Background Check (R)</label>
          <input type="number" min={0} className={inputCls} value={form.costs.backgroundCheck} onChange={(e) => setForm({ ...form, costs: { ...form.costs, backgroundCheck: Number(e.target.value) } })} />
        </div>
        <div>
          <label className={labelCls}>Technology (R)</label>
          <input type="number" min={0} className={inputCls} value={form.costs.technology} onChange={(e) => setForm({ ...form, costs: { ...form.costs, technology: Number(e.target.value) } })} />
        </div>
      </div>
      {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={submit} className={smallBtn}>{editingId ? "Save Changes" : "Add Vacancy"}</button>
        {editingId && <button onClick={resetForm} className={cancelBtn}>Cancel</button>}
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-ink/10">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
            <tr>
              <th className="px-3 py-2 font-medium">Position</th>
              <th className="px-3 py-2 font-medium">Open</th>
              <th className="px-3 py-2 font-medium">Accepted</th>
              <th className="px-3 py-2 font-medium">Offers</th>
              <th className="px-3 py-2 font-medium">Total Cost</th>
              <th className="px-3 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <tr key={v.id} className="border-b border-ink/5 last:border-0">
                <td className="px-3 py-2 font-medium text-ink">{v.position}</td>
                <td className="px-3 py-2 text-ink-soft/60">{v.openDate}</td>
                <td className="px-3 py-2 text-ink-soft/60">{v.offerAcceptedDate ?? "—"}</td>
                <td className="px-3 py-2 text-ink-soft/60">{v.offersAccepted}/{v.offersExtended}</td>
                <td className="px-3 py-2 text-ink-soft/60">R{totalCost(v).toLocaleString("en-ZA")}</td>
                <td className="px-3 py-2 text-right">
                  <button onClick={() => edit(v)} className="mr-2 text-xs font-semibold text-ink hover:underline">Edit</button>
                  <button onClick={() => remove(v.id)} className="text-xs font-semibold text-rose-500 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-ink-soft/40">No vacancies recorded.</td></tr>}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

// --- Generic compact periodic-entry section (reused for several KPIs) ----

function PeriodicSection<T extends { id: string }>({
  title, subtitle, items, setItems, store, fields, emptyRow, renderRow, periodKind, rules,
}: {
  /** Cadence of the "period" field, if the form has one. */
  periodKind?: PeriodKind;
  /** Form-specific checks (e.g. a part cannot exceed its total); return a message or null. */
  rules?: (row: Omit<T, "id">) => string | null;
  title: string;
  subtitle: string;
  items: T[];
  setItems: (v: T[]) => void;
  store: { save: (v: T[]) => void };
  fields: { key: keyof T; label: string; type?: string }[];
  emptyRow: () => Omit<T, "id">;
  renderRow: (item: T) => React.ReactNode[];
}) {
  const [form, setForm] = useState<Omit<T, "id">>(emptyRow());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function persist(next: T[]) {
    setItems(next);
    store.save(next);
  }
  function resetForm() {
    setForm(emptyRow());
    setEditingId(null);
    setError(null);
  }
  function submit() {
    const row = form as Record<string, unknown>;
    for (const f of fields) {
      const v = row[f.key as string];
      if (f.type === "number") {
        if (typeof v !== "number" || !Number.isFinite(v)) return setError(`${f.label} must be a number.`);
        if (v < 0) return setError(`${f.label} cannot be negative.`);
      } else if (!String(v ?? "").trim()) {
        return setError(`${f.label} is required.`);
      }
    }
    if (periodKind && "period" in row) {
      const bad = periodProblem(String(row.period).trim(), periodKind);
      if (bad) return setError(bad);
    }
    const ruleError = rules?.(form);
    if (ruleError) return setError(ruleError);
    setError(null);
    if (editingId) persist(items.map((it) => (it.id === editingId ? ({ ...form, id: editingId } as T) : it)));
    else persist([...items, { ...form, id: `${title}-${Date.now()}` } as T]);
    resetForm();
  }
  function edit(item: T) {
    setEditingId(item.id);
    setForm({ ...item });
    setError(null);
  }
  function remove(id: string) {
    persist(items.filter((it) => it.id !== id));
    if (editingId === id) resetForm();
  }

  return (
    <Section title={title} subtitle={subtitle}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {fields.map((f) => (
          <div key={String(f.key)}>
            <label className={labelCls}>{f.label}</label>
            <input
              type={f.type ?? "text"}
              className={inputCls}
              value={String((form as Record<string, unknown>)[f.key as string] ?? "")}
              onChange={(e) =>
                setForm({ ...form, [f.key]: f.type === "number" ? Number(e.target.value) : e.target.value } as Omit<T, "id">)
              }
            />
          </div>
        ))}
      </div>
      {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={submit} className={smallBtn}>{editingId ? "Save Changes" : "Add Entry"}</button>
        {editingId && <button onClick={resetForm} className={cancelBtn}>Cancel</button>}
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-ink/10">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
            <tr>
              {fields.map((f) => <th key={String(f.key)} className="px-3 py-2 font-medium">{f.label}</th>)}
              <th className="px-3 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-ink/5 last:border-0">
                {renderRow(item).map((cell, i) => <td key={i} className="px-3 py-2 text-ink-soft/70">{cell}</td>)}
                <td className="px-3 py-2 text-right">
                  <button onClick={() => edit(item)} className="mr-2 text-xs font-semibold text-ink hover:underline">Edit</button>
                  <button onClick={() => remove(item.id)} className="text-xs font-semibold text-rose-500 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={fields.length + 1} className="px-3 py-4 text-center text-ink-soft/40">No entries recorded.</td></tr>}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function EngagementSection() {
  const [items, setItems] = useState<EngagementSurvey[]>(() => engagementStore.load());
  return (
    <PeriodicSection<EngagementSurvey>
      title="Engagement Survey" subtitle="Feeds Employee Satisfaction / Engagement (ISO 23326:2022) — informational, no source target."
      periodKind="quarter"
      rules={(r) => (r.totalEmployees <= 0 ? "Total employees must be more than 0." : r.respondents > r.totalEmployees ? "Respondents cannot exceed total employees." : r.avgScore > 10 ? "Average score must be between 0 and 10." : null)}
      items={items} setItems={setItems} store={engagementStore}
      fields={[
        { key: "period", label: "Period" },
        { key: "respondents", label: "Respondents", type: "number" },
        { key: "totalEmployees", label: "Total Employees", type: "number" },
        { key: "avgScore", label: "Avg Score (0-10)", type: "number" },
      ]}
      emptyRow={() => ({ period: "", respondents: 0, totalEmployees: 0, avgScore: 0 })}
      renderRow={(i) => [i.period, i.respondents, i.totalEmployees, i.avgScore]}
    />
  );
}

function EnpsSection() {
  const [items, setItems] = useState<EnpsSurvey[]>(() => enpsStore.load());
  return (
    <PeriodicSection<EnpsSurvey>
      title="eNPS Survey" subtitle="Feeds Employee Net Promoter Score. Source target [HD-Q3] KPI Calc 2026: Neutral to +20."
      periodKind="quarter"
      rules={(r) => (r.promoters + r.passives + r.detractors <= 0 ? "Enter at least one response." : null)}
      items={items} setItems={setItems} store={enpsStore}
      fields={[
        { key: "period", label: "Period" },
        { key: "promoters", label: "Promoters (9-10)", type: "number" },
        { key: "passives", label: "Passives (7-8)", type: "number" },
        { key: "detractors", label: "Detractors (0-6)", type: "number" },
      ]}
      emptyRow={() => ({ period: "", promoters: 0, passives: 0, detractors: 0 })}
      renderRow={(i) => [i.period, i.promoters, i.passives, i.detractors]}
    />
  );
}

function TrainingSection() {
  const [items, setItems] = useState<TrainingRecord[]>(() => trainingStore.load());
  return (
    <PeriodicSection<TrainingRecord>
      title="Training" subtitle="Feeds Learning Hours per Employee (ISO/TS 30428, target 15-30 hrs/year) and Staff Training Completion Rate ([HD-Q3] R8, target ≥80%)."
      periodKind="quarter"
      rules={(r) => (r.employeePopulation <= 0 ? "Active headcount must be more than 0." : r.completedTrainings > r.assignedTrainings ? "Completed trainings cannot exceed assigned trainings." : null)}
      items={items} setItems={setItems} store={trainingStore}
      fields={[
        { key: "period", label: "Period" },
        { key: "totalHours", label: "Total Training Hours", type: "number" },
        { key: "employeePopulation", label: "Active Headcount", type: "number" },
        { key: "assignedTrainings", label: "Assigned Trainings", type: "number" },
        { key: "completedTrainings", label: "Completed Trainings", type: "number" },
      ]}
      emptyRow={() => ({ period: "", totalHours: 0, employeePopulation: 0, assignedTrainings: 0, completedTrainings: 0 })}
      renderRow={(i) => [i.period, i.totalHours, i.employeePopulation, i.assignedTrainings, i.completedTrainings]}
    />
  );
}

function PromotionSection() {
  const [items, setItems] = useState<PromotionRecord[]>(() => promotionStore.load());
  const employees = loadEmployees();
  return (
    <PeriodicSection<PromotionRecord>
      title="Promotions" subtitle="Feeds Internal Promotion Rate. Source target [HD-Q3] KPI Calc 2026: 3-8%."
      rules={(r) => (r.date > todayIso() ? "Promotion date cannot be in the future." : !employees.some((e) => e.id === r.employeeId) ? "Employee ID does not match anyone on the roster." : null)}
      items={items} setItems={setItems} store={promotionStore}
      fields={[
        { key: "date", label: "Date", type: "date" },
        { key: "employeeId", label: "Employee ID" },
        { key: "previousRole", label: "Previous Role" },
        { key: "newRole", label: "New Role" },
      ]}
      emptyRow={() => ({ date: "", employeeId: employees[0]?.id ?? "", previousRole: "", newRole: "" })}
      renderRow={(i) => [i.date, employees.find((e) => e.id === i.employeeId)?.name ?? i.employeeId, i.previousRole, i.newRole]}
    />
  );
}

function ComplianceSection() {
  const [items, setItems] = useState<PolicyAssessment[]>(() => complianceStore.load());
  return (
    <PeriodicSection<PolicyAssessment>
      title="Policy Compliance Assessments" subtitle="Feeds Policy Compliance/Non-Compliance Rate. Source targets [HD-Q3]: ≥95% / ≤5%."
      periodKind="quarter"
      rules={(r) => (r.applicableCount <= 0 ? "Applicable must be more than 0." : r.compliantCount + r.nonCompliantCount > r.applicableCount ? "Compliant plus non-compliant cannot exceed applicable." : null)}
      items={items} setItems={setItems} store={complianceStore}
      fields={[
        { key: "policy", label: "Policy" },
        { key: "period", label: "Period" },
        { key: "applicableCount", label: "Applicable", type: "number" },
        { key: "compliantCount", label: "Compliant", type: "number" },
        { key: "nonCompliantCount", label: "Non-Compliant", type: "number" },
      ]}
      emptyRow={() => ({ policy: "", period: "", applicableCount: 0, compliantCount: 0, nonCompliantCount: 0 })}
      renderRow={(i) => [i.policy, i.period, i.applicableCount, i.compliantCount, i.nonCompliantCount]}
    />
  );
}

function PayrollSection() {
  const [items, setItems] = useState<PayrollPeriod[]>(() => payrollStore.load());
  return (
    <PeriodicSection<PayrollPeriod>
      title="Payroll Runs" subtitle="Feeds Payroll Accuracy. Source target [HD-Q3] KPI Calc 2026: 99-100%. Aggregate counts only — no payslips or bank details stored."
      periodKind="month"
      rules={(r) => (r.totalTransactions <= 0 ? "Total transactions must be more than 0." : r.correctTransactions > r.totalTransactions ? "Correct transactions cannot exceed total transactions." : null)}
      items={items} setItems={setItems} store={payrollStore}
      fields={[
        { key: "period", label: "Period" },
        { key: "totalTransactions", label: "Total Transactions", type: "number" },
        { key: "correctTransactions", label: "Correct Transactions", type: "number" },
      ]}
      emptyRow={() => ({ period: "", totalTransactions: 0, correctTransactions: 0 })}
      renderRow={(i) => [i.period, i.totalTransactions, i.correctTransactions]}
    />
  );
}

function SalarySplitSection() {
  const [items, setItems] = useState<SalarySplitEntry[]>(() => salarySplitStore.load());
  return (
    <PeriodicSection<SalarySplitEntry>
      title="Salary Split" subtitle="Core vs Support Functions, per [HD-Q3] KPI Calc 2026 R14. Target 70/30 or 60/40 — informational."
      periodKind="quarter"
      rules={(r) => (r.corePct > 100 ? "Core function % must be between 0 and 100." : null)}
      items={items} setItems={setItems} store={salarySplitStore}
      fields={[
        { key: "period", label: "Period" },
        { key: "corePct", label: "Core Function %", type: "number" },
      ]}
      emptyRow={() => ({ period: "", corePct: 50 })}
      renderRow={(i) => [i.period, `${i.corePct}% / ${100 - i.corePct}%`]}
    />
  );
}

function BenefitsCtcSection() {
  const [items, setItems] = useState<BenefitCostEntry[]>(() => benefitsCtcStore.load());
  return (
    <PeriodicSection<BenefitCostEntry>
      title="Employee Benefits — Cost to Company" subtitle="Formula per [HD-Q3] KPI Calc 2026 R15: cost/employee × subscribers × 12."
      periodKind="quarter"
      items={items} setItems={setItems} store={benefitsCtcStore}
      fields={[
        { key: "period", label: "Period" },
        { key: "costPerEmployee", label: "Cost per Employee (R)", type: "number" },
        { key: "subscribedCount", label: "Subscribed Employees", type: "number" },
      ]}
      emptyRow={() => ({ period: "", costPerEmployee: 0, subscribedCount: 0 })}
      renderRow={(i) => [i.period, `R${i.costPerEmployee}`, i.subscribedCount]}
    />
  );
}

function BenefitsUtilSection() {
  const [items, setItems] = useState<BenefitEnrollment[]>(() => benefitsUtilStore.load());
  return (
    <PeriodicSection<BenefitEnrollment>
      title="Benefits Utilisation" subtitle="Feeds Benefits Utilisation Rate per benefit — no source target."
      periodKind="quarter"
      rules={(r) => (r.eligibleCount <= 0 ? "Eligible must be more than 0." : r.enrolledCount > r.eligibleCount ? "Enrolled cannot exceed eligible." : null)}
      items={items} setItems={setItems} store={benefitsUtilStore}
      fields={[
        { key: "benefitName", label: "Benefit" },
        { key: "period", label: "Period" },
        { key: "eligibleCount", label: "Eligible", type: "number" },
        { key: "enrolledCount", label: "Enrolled", type: "number" },
      ]}
      emptyRow={() => ({ benefitName: "", period: "", eligibleCount: 0, enrolledCount: 0 })}
      renderRow={(i) => [i.benefitName, i.period, i.eligibleCount, i.enrolledCount]}
    />
  );
}

function HrRequestSection() {
  const [items, setItems] = useState<HrRequest[]>(() => hrRequestStore.load());
  return (
    <PeriodicSection<HrRequest>
      title="HR Requests" subtitle="Feeds HR Response Time and SLA Compliance — SLA target is organisation-configurable below, not source-stated."
      rules={(r) => (r.receivedAt.slice(0, 10) > todayIso() ? "Received date cannot be in the future." : r.firstResponseAt < r.receivedAt ? "First response cannot be before the request was received." : null)}
      items={items} setItems={setItems} store={hrRequestStore}
      fields={[
        { key: "category", label: "Category" },
        { key: "receivedAt", label: "Received At", type: "datetime-local" },
        { key: "firstResponseAt", label: "First Response At", type: "datetime-local" },
      ]}
      emptyRow={() => ({ category: "", receivedAt: "", firstResponseAt: "" })}
      renderRow={(i) => [i.category, i.receivedAt.replace("T", " "), i.firstResponseAt.replace("T", " ")]}
    />
  );
}

function HrConfigSection() {
  const [config, setConfig] = useState<HrConfig>(() => hrConfigStore.load());
  function save(next: HrConfig) {
    setConfig(next);
    hrConfigStore.save(next);
  }
  return (
    <Section title="Organisation Configuration" subtitle="Values that are organisation-specific, not sourced from any document — clearly separated from the standard formulas above.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={labelCls}>HR Team Headcount (for HR-to-Employee Ratio)</label>
          <input type="number" min={1} className={inputCls} value={config.hrTeamHeadcount} onChange={(e) => save({ ...config, hrTeamHeadcount: Number(e.target.value) })} />
        </div>
        <div>
          <label className={labelCls}>HR Response SLA Target (hours)</label>
          <input type="number" min={1} className={inputCls} value={config.slaTargetHours} onChange={(e) => save({ ...config, slaTargetHours: Number(e.target.value) })} />
        </div>
        <div>
          <label className={labelCls}>Underrepresented Group Definition (for Underrepresented Groups %)</label>
          <select className={inputCls} value={config.underrepresentedGroupBasis} onChange={(e) => save({ ...config, underrepresentedGroupBasis: e.target.value as HrConfig["underrepresentedGroupBasis"] })}>
            <option value="Youth">Youth (18-29, per [HD-Q3] Sheet6 ETI terminology)</option>
            <option value="Female">Female</option>
          </select>
          <p className="mt-1 text-xs text-ink-soft/40">
            [HD-Q3] R18 does not define "underrepresented" — this is not the organisation's confirmed definition, only a configurable example.
          </p>
        </div>
      </div>
    </Section>
  );
}

function TierBPanel() {
  const metrics = buildTierBMetrics();
  return (
    <section className="rounded-3xl bg-ink p-5 text-white shadow-sm">
      <h3 className="mb-1 text-sm font-semibold">Additional HR Metrics — No Source Target Configured</h3>
      <p className="mb-3 text-xs text-white/40">
        Calculated from real data below using a recognised methodology, but no HR document or standard gives a target for these —
        shown as plain values rather than inventing green/amber/red thresholds.
      </p>
      <div className="flex flex-col gap-2">
        {metrics.map((m) => (
          <div key={m.id} className="rounded-xl bg-white/5 px-3 py-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-white/90">{m.name}</span>
              <span className="text-sm font-semibold text-butter">{m.value}</span>
            </div>
            <p className="mt-0.5 text-xs text-white/40">{m.formula} — {m.source}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function RagProvenancePanel() {
  const ragKpis = KPI_DEFINITIONS.filter((d) => d.hasConfiguredThreshold);
  return (
    <section className="card-surface rounded-3xl border border-ink/10 p-5 shadow-sm">
      <h3 className="mb-1 text-sm font-semibold text-ink">RAG Threshold Provenance</h3>
      <p className="mb-3 text-xs text-ink-soft/40">
        Every Green/Amber/Red KPI card above, showing exactly which boundary came from the organisation's own source
        documents and which is an implementation default added only to give a graduated Amber band — never presented
        as if the organisation specified it. {ragKpis.length} of {KPI_DEFINITIONS.length} KPIs use RAG status.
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
                <td className="px-3 py-2 text-ink-soft/60">{d.target ?? "Not configured"}</td>
                <td className={`px-3 py-2 ${d.greenThresholdSource === "organisation-source" ? "text-emerald-600 font-medium" : "text-ink-soft/60"}`}>
                  {d.greenThresholdSource}
                </td>
                <td className={`px-3 py-2 ${d.amberThresholdSource === "organisation-source" ? "text-emerald-600 font-medium" : "text-amber-600"}`}>
                  {d.amberThresholdSource}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function HrKpiExtras() {
  const { user } = useAuth();
  const isAdmin = !!user?.roles.includes("admin");
  const [resetKey, setResetKey] = useState(0);
  // TierBPanel and RagProvenancePanel are derived, read-only views (no state
  // of their own) that must reflect changes made in OTHER sections on this
  // page — e.g. switching the Underrepresented Group basis in Organisation
  // Configuration must update the Underrepresented Groups % value shown in
  // TierBPanel above it. Each editable section already updates its own
  // display immediately via its own local state; this listener is what
  // makes the read-only derived panels stay in sync with everyone else's
  // edits without requiring a page reload.
  const [, forceRefresh] = useState(0);
  useEffect(() => {
    const handler = () => forceRefresh((n) => n + 1);
    window.addEventListener("buhle-data-changed", handler);
    return () => window.removeEventListener("buhle-data-changed", handler);
  }, []);

  function handleResetAll() {
    if (!isAdmin) return;
    if (!window.confirm("Reset all additional HR KPI demonstration data back to the original sample dataset? This replaces the shared data for everyone.")) return;
    resetAllHrExtras();
    setResetKey((k) => k + 1);
  }

  return (
    <div key={resetKey} className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft/50">Additional HR KPIs</h2>
          <p className="mt-1 text-xs text-ink-soft/40">
            Implemented using recognised HR methodologies (SHRM, ISO/TC 260 technical specifications, CIPD) rather than inventing
            formulas. Source-stated targets from [HD-Q3] "KPI Calc 2026" are used where they exist; everything else is shown
            informationally below, with no invented thresholds.
          </p>
        </div>
        {/* Replaces everyone's shared data, so only administrators get it. */}
        {isAdmin && (
          <button onClick={handleResetAll} className="shrink-0 rounded-full border border-ink/10 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-ink-soft/70 hover:bg-white">
            Reset Demo Data
          </button>
        )}
      </div>

      <RagProvenancePanel />
      <TierBPanel />
      <VacancySection />
      <EnpsSection />
      <EngagementSection />
      <TrainingSection />
      <PromotionSection />
      <ComplianceSection />
      <PayrollSection />
      <SalarySplitSection />
      <BenefitsCtcSection />
      <BenefitsUtilSection />
      <HrRequestSection />
      <HrConfigSection />
    </div>
  );
}
