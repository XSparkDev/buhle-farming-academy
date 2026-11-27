import { useEffect, useState } from "react";
import { getKpiThresholds, saveKpiThreshold, type KpiThreshold } from "../data/storage";
import { useLiveKpis } from "../data/useLiveKpis";
import { supabase } from "../lib/supabase";
import type { Database } from "../lib/database.types";
import type { Kpi } from "../types";
import { useAuth } from "../auth/AuthContext";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
const ROLES = ["board", "executive", "department_manager", "finance", "operations", "farm", "hr", "marketing", "alumni", "admin"];

export function Administration() {
  const kpis = useLiveKpis();
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("profiles").select("*").order("name").then(({ data, error }) => {
      if (error) setProfileError(error.message);
      else setProfiles(data ?? []);
    });
  }, []);

  async function changeRole(id: string, role: string) {
    setProfileError(null);
    const { data, error } = await supabase.from("profiles").update({ role }).eq("id", id).select().single();
    if (error) setProfileError(error.message);
    else setProfiles((prev) => prev.map((p) => (p.id === id ? data : p)));
  }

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

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-soft/50">Users &amp; Roles</h2>
        {profileError && <p role="alert" className="mb-2 text-xs text-rose-700">{profileError}</p>}
        <div className="card-surface overflow-hidden rounded-3xl border border-ink/10 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Email</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">Department</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((u) => (
                <tr key={u.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-2 text-ink">{u.name}</td>
                  <td className="px-4 py-2 text-ink-soft/50">{u.email}</td>
                  <td className="px-4 py-2">
                    <select
                      aria-label={`Role for ${u.email}`}
                      className="rounded-full border border-ink/10 bg-white px-3 py-1 capitalize text-ink-soft/80 disabled:opacity-50"
                      value={u.role ?? ""}
                      disabled={u.id === user?.id}
                      title={u.id === user?.id ? "You cannot change your own role" : undefined}
                      onChange={(e) => changeRole(u.id, e.target.value)}
                    >
                      {!u.role && <option value="">No role</option>}
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{r.replace("_", " ")}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2 text-ink-soft/70">{u.department ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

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
