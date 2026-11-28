import { useAuth } from "../../auth/AuthContext";
import { periodProblem } from "../../data/dates";
import { useState } from "react";
import {
  loadEmployees,
  saveEmployees,
  resetEmployees,
  loadAttendance,
  saveAttendance,
  resetAttendance,
  computeTurnoverQuarters,
  type Employee,
  type EmployeeStatus,
  type AttendanceEntry,
} from "../../data/hrStore";

const emptyEmployee = (): Omit<Employee, "id"> => ({
  name: "",
  status: "Active",
  startDate: "",
});

const emptyAttendance = (): Omit<AttendanceEntry, "id"> => ({
  period: "",
  scheduledDays: 0,
  absentDays: 0,
});

const TURNOVER_QUARTERS = [
  { year: 2026, q: 1 },
  { year: 2026, q: 2 },
  { year: 2026, q: 3 },
];

export function HrDataEntry() {
  const { user } = useAuth();
  const isAdmin = !!user?.roles.includes("admin");
  const [employees, setEmployees] = useState<Employee[]>(() => loadEmployees());
  const [attendance, setAttendance] = useState<AttendanceEntry[]>(() => loadAttendance());

  const [empForm, setEmpForm] = useState(emptyEmployee());
  const [empEditingId, setEmpEditingId] = useState<string | null>(null);
  const [empError, setEmpError] = useState<string | null>(null);

  const [attForm, setAttForm] = useState(emptyAttendance());
  const [attEditingId, setAttEditingId] = useState<string | null>(null);
  const [attError, setAttError] = useState<string | null>(null);

  const turnoverQuarters = computeTurnoverQuarters(employees, TURNOVER_QUARTERS);
  const latestTurnover = turnoverQuarters[turnoverQuarters.length - 1];

  function persistEmployees(next: Employee[]) {
    setEmployees(next);
    saveEmployees(next);
  }

  function persistAttendance(next: AttendanceEntry[]) {
    setAttendance(next);
    saveAttendance(next);
  }

  function resetEmpForm() {
    setEmpForm(emptyEmployee());
    setEmpEditingId(null);
    setEmpError(null);
  }

  function resetAttForm() {
    setAttForm(emptyAttendance());
    setAttEditingId(null);
    setAttError(null);
  }

  function submitEmployee() {
    if (!empForm.name.trim()) return setEmpError("Name is required.");
    if (!empForm.startDate) return setEmpError("Start date is required.");
    if (empForm.status === "Exited") {
      if (!empForm.exitDate) return setEmpError("Exit date is required for an exited employee.");
      if (empForm.exitDate < empForm.startDate) return setEmpError("Exit date cannot be before the start date.");
      if (!empForm.exitReason?.trim()) return setEmpError("Exit reason is required for an exited employee.");
    }
    setEmpError(null);

    if (empEditingId) {
      persistEmployees(employees.map((e) => (e.id === empEditingId ? { ...empForm, id: empEditingId } : e)));
    } else {
      persistEmployees([...employees, { ...empForm, id: `e-${Date.now()}` }]);
    }
    resetEmpForm();
  }

  function editEmployee(emp: Employee) {
    setEmpEditingId(emp.id);
    setEmpForm({ ...emp });
    setEmpError(null);
  }

  function deleteEmployee(id: string) {
    persistEmployees(employees.filter((e) => e.id !== id));
    if (empEditingId === id) resetEmpForm();
  }

  function submitAttendance() {
    const badPeriod = periodProblem(attForm.period, "month");
    if (badPeriod) return setAttError(badPeriod);
    if (attForm.scheduledDays <= 0) return setAttError("Scheduled days must be greater than 0.");
    if (attForm.absentDays < 0) return setAttError("Absent days cannot be negative.");
    if (attForm.absentDays > attForm.scheduledDays) return setAttError("Absent days cannot exceed scheduled days.");
    if (!attEditingId && attendance.some((a) => a.period === attForm.period)) {
      return setAttError("An entry for this period already exists — edit it instead.");
    }
    setAttError(null);

    if (attEditingId) {
      persistAttendance(attendance.map((a) => (a.id === attEditingId ? { ...attForm, id: attEditingId } : a)));
    } else {
      persistAttendance([...attendance, { ...attForm, id: `a-${Date.now()}` }]);
    }
    resetAttForm();
  }

  function editAttendance(entry: AttendanceEntry) {
    setAttEditingId(entry.id);
    setAttForm({ ...entry });
    setAttError(null);
  }

  function deleteAttendance(id: string) {
    persistAttendance(attendance.filter((a) => a.id !== id));
    if (attEditingId === id) resetAttForm();
  }

  function handleResetAll() {
    if (!isAdmin) return;
    if (!window.confirm("Reset HR demonstration data back to the original sample dataset? This replaces the shared HR data for everyone and discards all changes.")) return;
    persistEmployees(resetEmployees());
    persistAttendance(resetAttendance());
    resetEmpForm();
    resetAttForm();
  }

  const inputCls = "w-full rounded-full border border-ink/10 bg-white px-3 py-1.5 text-sm text-ink";
  const labelCls = "mb-1 block text-xs font-medium text-ink-soft/60";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft/50">HR Data Entry</h2>
          <p className="mt-1 text-xs text-ink-soft/40">
            Feeds the Staff Absenteeism Rate and Staff Turnover Rate KPIs above. Changes are saved to the shared
            database and are visible to everyone with HR access.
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
        <h3 className="mb-3 text-sm font-semibold">Formula &amp; Source Notes</h3>
        <div className="flex flex-col gap-3 text-sm text-white/80">
          <p>
            <span className="font-semibold text-white">Staff Turnover Rate — two source definitions, both shown.</span>{" "}
            HR's own "KPI Calc 2026" documentation defines Turnover Rate as{" "}
            <span className="font-mono text-butter">Exits ÷ Average Headcount</span> (goal 12%). The department's own
            "Turnover Rate" tracking sheets instead compute it as{" "}
            <span className="font-mono text-butter">Terminations ÷ Starting Headcount</span>. Neither source resolves
            this — the KPI Calc sheet even records two different starting-headcount figures for the same quarter.
            The dashboard card above uses the <strong>formal definition</strong>{" "}
            ({latestTurnover ? `${latestTurnover.terminations} exits ÷ ${latestTurnover.avgHeadcount} avg headcount = ${latestTurnover.formalRate}%` : "—"}
            ); the <strong>historical definition</strong> for the same quarter is{" "}
            {latestTurnover ? `${latestTurnover.terminations} exits ÷ ${latestTurnover.startingHeadcount} starting headcount = ${latestTurnover.historicalRate}%` : "—"}.
            This requires confirmation from HR before production use.
          </p>
          <p>
            <span className="font-semibold text-white">Staff Absenteeism Rate — not a confirmed KPI.</span> This
            metric does not appear in any HR KPI documentation. It exists only because the pre-existing dashboard
            already tracked it; the HR Manager's own submission states Praxima "does not track absenteeism." Kept
            here as working demonstration functionality, not represented as departmental-confirmed.
          </p>
        </div>
      </section>

      {/* Employee roster */}
      <section className="card-surface rounded-3xl border border-ink/10 p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-ink">Employee Roster</h3>
        <p className="mb-3 text-xs text-ink-soft/40">
          Fields limited to what the Turnover Rate calculation requires (status, start date, exit date) plus a name
          for identification — division/position were removed as unnecessary personal data not used by any
          confirmed KPI.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label className={labelCls}>Name</label>
            <input className={inputCls} value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Status</label>
            <select
              className={inputCls}
              value={empForm.status}
              onChange={(e) => setEmpForm({ ...empForm, status: e.target.value as EmployeeStatus })}
            >
              <option value="Active">Active</option>
              <option value="Exited">Exited</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Start Date</label>
            <input type="date" className={inputCls} value={empForm.startDate} onChange={(e) => setEmpForm({ ...empForm, startDate: e.target.value })} />
          </div>
          {empForm.status === "Exited" && (
            <div>
              <label className={labelCls}>Exit Date</label>
              <input type="date" className={inputCls} value={empForm.exitDate ?? ""} onChange={(e) => setEmpForm({ ...empForm, exitDate: e.target.value })} />
            </div>
          )}
          {empForm.status === "Exited" && (
            <div className="lg:col-span-2">
              <label className={labelCls}>Exit Reason</label>
              <input className={inputCls} value={empForm.exitReason ?? ""} onChange={(e) => setEmpForm({ ...empForm, exitReason: e.target.value })} placeholder="Resignation, Contract Expired, Retrenchment…" />
            </div>
          )}
        </div>
        {empError && <p className="mt-2 text-xs font-medium text-rose-600">{empError}</p>}
        <div className="mt-3 flex gap-2">
          <button onClick={submitEmployee} className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft">
            {empEditingId ? "Save Changes" : "Add Employee"}
          </button>
          {empEditingId && (
            <button onClick={resetEmpForm} className="rounded-full border border-ink/10 bg-white px-4 py-1.5 text-xs font-semibold text-ink-soft/70">
              Cancel
            </button>
          )}
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto rounded-2xl border border-ink/10">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Start</th>
                <th className="px-3 py-2 font-medium">Exit</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-3 py-2 font-medium text-ink">{e.name}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${e.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-ink/5 text-ink-soft/50"}`}>
                      {e.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-ink-soft/60">{e.startDate}</td>
                  <td className="px-3 py-2 text-ink-soft/60">{e.exitDate ?? "—"}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => editEmployee(e)} className="mr-2 text-xs font-semibold text-ink hover:underline">Edit</button>
                    <button onClick={() => deleteEmployee(e.id)} className="text-xs font-semibold text-rose-500 hover:underline">Delete</button>
                  </td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-4 text-center text-ink-soft/40">No employees recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Attendance */}
      <section className="card-surface rounded-3xl border border-ink/10 p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-ink">Monthly Attendance</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className={labelCls}>Period (YYYY-MM)</label>
            <input className={inputCls} placeholder="2026-09" value={attForm.period} onChange={(e) => setAttForm({ ...attForm, period: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Scheduled Person-Days</label>
            <input type="number" min={0} className={inputCls} value={attForm.scheduledDays} onChange={(e) => setAttForm({ ...attForm, scheduledDays: Number(e.target.value) })} />
          </div>
          <div>
            <label className={labelCls}>Absent Person-Days</label>
            <input type="number" min={0} className={inputCls} value={attForm.absentDays} onChange={(e) => setAttForm({ ...attForm, absentDays: Number(e.target.value) })} />
          </div>
          <div>
            <label className={labelCls}>Notes (optional)</label>
            <input className={inputCls} value={attForm.notes ?? ""} onChange={(e) => setAttForm({ ...attForm, notes: e.target.value })} />
          </div>
        </div>
        {attError && <p className="mt-2 text-xs font-medium text-rose-600">{attError}</p>}
        <div className="mt-3 flex gap-2">
          <button onClick={submitAttendance} className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft">
            {attEditingId ? "Save Changes" : "Add Entry"}
          </button>
          {attEditingId && (
            <button onClick={resetAttForm} className="rounded-full border border-ink/10 bg-white px-4 py-1.5 text-xs font-semibold text-ink-soft/70">
              Cancel
            </button>
          )}
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-ink/10">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
              <tr>
                <th className="px-3 py-2 font-medium">Period</th>
                <th className="px-3 py-2 font-medium">Scheduled</th>
                <th className="px-3 py-2 font-medium">Absent</th>
                <th className="px-3 py-2 font-medium">Rate</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {[...attendance].sort((a, b) => a.period.localeCompare(b.period)).map((a) => (
                <tr key={a.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-3 py-2 font-medium text-ink">{a.period}</td>
                  <td className="px-3 py-2 text-ink-soft/70">{a.scheduledDays}</td>
                  <td className="px-3 py-2 text-ink-soft/70">{a.absentDays}</td>
                  <td className="px-3 py-2 text-ink-soft/70">{a.scheduledDays > 0 ? ((a.absentDays / a.scheduledDays) * 100).toFixed(1) : "0.0"}%</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => editAttendance(a)} className="mr-2 text-xs font-semibold text-ink hover:underline">Edit</button>
                    <button onClick={() => deleteAttendance(a.id)} className="text-xs font-semibold text-rose-500 hover:underline">Delete</button>
                  </td>
                </tr>
              ))}
              {attendance.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-4 text-center text-ink-soft/40">No attendance entries recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
