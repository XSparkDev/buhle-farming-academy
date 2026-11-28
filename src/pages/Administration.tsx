import { useState } from "react";
import { getKpiThresholds, saveKpiThreshold, type KpiThreshold } from "../data/storage";
import { useLiveKpis } from "../data/useLiveKpis";
import type { Kpi } from "../types";
import { UserManagement } from "../components/admin/UserManagement";


export function Administration() {
  const kpis = useLiveKpis(true); // every KPI, so targets can be set before any figures exist

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Administration</h1>
        <p className="text-sm text-ink-soft/60">
          System configuration — KPI thresholds, users and escalation rules. Changes here do not require a code
          change (Section 9 of the product brief).
        </p>
      </div>

      <section>
        <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-soft/50">KPI Thresholds</h2>
        <p className="mb-3 text-xs text-ink-soft/50">
          Saved changes apply to every signed-in user straight away. For KPIs where lower is better,
          “Green” and “Amber” are upper limits.
        </p>
        <div className="card-surface overflow-x-auto rounded-3xl border border-ink/10 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
              <tr>
                <th className="px-4 py-2.5 font-medium">KPI</th>
                <th className="px-4 py-2.5 font-medium">Owner</th>
                <th className="px-4 py-2.5 font-medium">Frequency</th>
                <th className="px-4 py-2.5 font-medium">Target</th>
                <th className="px-4 py-2.5 font-medium">Green ≥</th>
                <th className="px-4 py-2.5 font-medium">Amber ≥</th>
                <th className="px-4 py-2.5 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {kpis.map((k) => (
                <ThresholdRow key={k.id} kpi={k} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <UserManagement />

      <section className="card-surface rounded-3xl border border-ink/10 p-6 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-soft/50">Escalation Rules</h2>
        <p className="text-sm text-ink-soft/70">Green → Monitor. Amber → Department Manager + Corrective Action. Red → Executive Management → Board → Immediate Intervention.</p>
        <p className="mt-2 text-xs text-ink-soft/40">
          Escalation recipients are configurable per department in a production build; this demo uses fixed
          role-based routing shown above.
        </p>
      </section>
    </div>
  );
}

const FIELDS: { key: keyof KpiThreshold; label: string }[] = [
  { key: "target", label: "Target" },
  { key: "greenThreshold", label: "Green threshold" },
  { key: "amberThreshold", label: "Amber threshold" },
];

function ThresholdRow({ kpi }: { kpi: Kpi }) {
  const current: KpiThreshold = { target: kpi.target, greenThreshold: kpi.greenThreshold, amberThreshold: kpi.amberThreshold };
  const [draft, setDraft] = useState<Record<keyof KpiThreshold, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const overridden = getKpiThresholds().has(kpi.id);

  const shown = draft ?? { target: String(current.target), greenThreshold: String(current.greenThreshold), amberThreshold: String(current.amberThreshold) };
  const parsed = FIELDS.map((f) => Number(shown[f.key]));
  const valid = FIELDS.every((f, i) => shown[f.key].trim() !== "" && Number.isFinite(parsed[i]));
  const dirty = draft !== null && FIELDS.some((f, i) => parsed[i] !== current[f.key]);

  async function save(value: KpiThreshold | null) {
    setSaving(true);
    setError(null);
    const err = await saveKpiThreshold(kpi.id, value);
    setSaving(false);
    if (err) setError(err);
    else setDraft(null);
  }

  return (
    <tr className="border-b border-ink/5 last:border-0">
      <td className="px-4 py-2 font-medium text-ink">
        {kpi.name}
        {error && <p role="alert" className="mt-1 text-xs font-normal text-rose-700">{error}</p>}
      </td>
      <td className="px-4 py-2 text-ink-soft/70">{kpi.owner}</td>
      <td className="px-4 py-2 capitalize text-ink-soft/70">{kpi.measurementFrequency}</td>
      {FIELDS.map((f) => (
        <td key={f.key} className="px-4 py-2">
          <input
            type="number"
            aria-label={`${f.label} for ${kpi.name}`}
            className="w-28 rounded-full border border-ink/10 bg-white px-3 py-1"
            value={shown[f.key]}
            onChange={(e) => setDraft({ ...shown, [f.key]: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && dirty && valid) save({ target: parsed[0], greenThreshold: parsed[1], amberThreshold: parsed[2] });
              if (e.key === "Escape") setDraft(null);
            }}
          />
        </td>
      ))}
      <td className="whitespace-nowrap px-4 py-2 text-xs">
        {dirty ? (
          <>
            <button
              type="button"
              disabled={!valid || saving}
              className="rounded-full bg-ink px-3 py-1 font-medium text-white disabled:opacity-40"
              onClick={() => save({ target: parsed[0], greenThreshold: parsed[1], amberThreshold: parsed[2] })}
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button type="button" className="ml-2 text-ink-soft/60 underline" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </>
        ) : overridden ? (
          <button type="button" disabled={saving} className="text-ink-soft/60 underline" onClick={() => save(null)}>
            Reset to default
          </button>
        ) : null}
      </td>
    </tr>
  );
}
