import { useEffect, useMemo, useRef, useState } from "react";
import { DEMO_KPIS } from "./demoData";
import { buildLiveHrKpis } from "./hrStore";
import { buildLiveFinanceKpis } from "./financeStore";
import { buildTierAHrKpis } from "./hrKpiExtras";
import { applyDeptKpiEntries } from "./departmentKpis";
import { getStatus } from "./kpiEngine";
import { getKpiSnapshots, getKpiThresholds } from "./storage";
import { useAuth } from "../auth/AuthContext";
import { canPublishKpiDepartment, canReadFinanceData, canReadHrData } from "../auth/permissions";
import { supabase } from "../lib/supabase";
import type { Json } from "../lib/database.types";
import type { Department, Kpi, Risk, RiskCategory, Role } from "../types";

/** The KPI definitions (name, owner, unit, target and limits) with no figures. A KPI
 * only gets figures from data entered in the app, or from a snapshot another
 * department published; until then it has an empty history and is left out. */
const KPI_DEFINITIONS: Kpi[] = DEMO_KPIS.map((k) => ({
  ...k,
  currentValue: 0,
  previousValue: 0,
  history: [],
  insight: "No figures have been entered yet.",
}));

/** True when a KPI has real figures behind it. */
export const hasData = (k: Kpi) => k.history.length > 0;

/** KPIs for a role. Departments whose raw records the role may read are calculated
 * live from those records; the other departments' KPIs come from the snapshots that
 * department publishes (kpi_snapshots) — so e.g. the Board sees HR/Finance KPIs
 * without ever being able to read individual staff or finance records.
 * KPIs without figures are left out unless includeEmpty (the admin thresholds table). */
export function computeLiveKpis(roles: Role[], applyOverrides = true, includeEmpty = false): Kpi[] {
  const hrLive = canReadHrData(roles);
  const finLive = canReadFinanceData(roles);

  // Department figures (Operations, Farming, Marketing, Alumni) are readable by every role.
  let base: Kpi[] = applyDeptKpiEntries(KPI_DEFINITIONS);
  if (hrLive) base = buildLiveHrKpis(base);
  if (finLive) base = buildLiveFinanceKpis(base);
  const live = hrLive ? [...base, ...buildTierAHrKpis()] : base;

  const isLive = (dept: string) => (dept === "Human Resources" && hrLive) || (dept === "Finance" && finLive);
  const result = [...live];
  for (const snap of getKpiSnapshots()) {
    if (!snap?.id || !snap.department || !Array.isArray(snap.history)) continue; // ignore malformed rows
    if (isLive(snap.department)) continue;
    const i = result.findIndex((k) => k.id === snap.id);
    if (i >= 0) result[i] = snap;
    else result.push(snap);
  }
  const shown = includeEmpty ? result : result.filter(hasData);
  // Admin-set target/threshold overrides apply to every KPI, live or published.
  // Snapshots are published without overrides so removing an override takes effect everywhere.
  const overrides = getKpiThresholds();
  return applyOverrides && overrides.size ? shown.map((k) => (overrides.has(k.id) ? { ...k, ...overrides.get(k.id) } : k)) : shown;
}

/** Returns the KPIs for the signed-in role (see computeLiveKpis), plus the extra HR
 * KPIs built on recognised methodology (Tier A — see hrKpiExtras.ts). Recomputes
 * whenever HR/Finance data is saved anywhere in the app. */
export function useLiveKpis(includeEmpty = false): Kpi[] {
  const { user } = useAuth();
  const roles = user?.roles;
  const rolesKey = roles?.join(",");
  const [kpis, setKpis] = useState<Kpi[]>(() => (roles ? computeLiveKpis(roles, true, includeEmpty) : []));

  useEffect(() => {
    if (!roles) return;
    const handler = () => setKpis(computeLiveKpis(roles, true, includeEmpty));
    handler();
    window.addEventListener("buhle-data-changed", handler);
    return () => window.removeEventListener("buhle-data-changed", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rolesKey tracks the roles' contents
  }, [rolesKey, includeEmpty]);

  return kpis;
}

/** Publishes the department KPIs this role is allowed to publish (HR / Finance, from
 * the data it can read) to kpi_snapshots so roles without access to the raw records
 * see current figures. Mount once (AppShell). Debounced; skips unchanged values. */
export function useKpiPublisher(): void {
  const { user } = useAuth();
  const roles = user?.roles;
  const rolesKey = roles?.join(",");
  const lastPublished = useRef(new Map<string, string>());

  useEffect(() => {
    if (!roles || !(canPublishKpiDepartment(roles, "Human Resources") || canPublishKpiDepartment(roles, "Finance"))) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const publish = async () => {
      const rows = computeLiveKpis(roles, false)
        .filter((k) => canPublishKpiDepartment(roles, k.department))
        .map((k) => ({ kpi_id: k.id, kpi: k as unknown as Json, json: JSON.stringify(k) }))
        .filter((r) => lastPublished.current.get(r.kpi_id) !== r.json);
      // Summaries for KPIs that no longer have figures (e.g. data deleted) are removed,
      // so other roles stop seeing them.
      const published = new Set(getKpiSnapshots().map((k) => k.id));
      const stale = computeLiveKpis(roles, false, true)
        .filter((k) => canPublishKpiDepartment(roles, k.department) && !hasData(k) && published.has(k.id))
        .map((k) => k.id);
      if (stale.length) {
        const { error } = await supabase.from("kpi_snapshots").delete().in("kpi_id", stale);
        if (error) console.error("KPI snapshot cleanup failed:", error.message);
      }
      if (!rows.length) return;
      const { error } = await supabase
        .from("kpi_snapshots")
        .upsert(rows.map(({ kpi_id, kpi }) => ({ kpi_id, kpi, updated_at: new Date().toISOString() })));
      if (error) {
        console.error("KPI snapshot publish failed:", error.message);
        return;
      }
      rows.forEach((r) => lastPublished.current.set(r.kpi_id, r.json));
    };

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(publish, 800);
    };
    schedule();
    window.addEventListener("buhle-data-changed", schedule);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("buhle-data-changed", schedule);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rolesKey tracks the roles' contents
  }, [rolesKey]);
}

const RISK_CATEGORY: Record<Department, RiskCategory> = {
  Executive: "Financial",
  Finance: "Financial",
  Operations: "Academic",
  "Commercial Farming": "Farming",
  "Human Resources": "HR",
  Marketing: "Marketing",
  Alumni: "Alumni",
};

/** Early warnings, raised only from KPIs with real figures: amber = Emerging Risk,
 * red = Critical. Uses the same getStatus() as the KPI card, so they never disagree. */
export function risksFromKpis(kpis: Kpi[]): Risk[] {
  return kpis
    .filter(hasData)
    .map((kpi) => ({ kpi, level: getStatus(kpi) }))
    .filter(({ level }) => level !== "green")
    .map(({ kpi, level }) => ({
      id: `risk-${kpi.id}`,
      category: RISK_CATEGORY[kpi.department],
      department: kpi.department,
      name: level === "red" ? `${kpi.name} — critical` : `${kpi.name} — below target`,
      description: kpi.insight,
      kpiId: kpi.id,
      currentValue: kpi.currentValue,
      target: kpi.target,
      threshold: kpi.amberThreshold,
      level,
      dateDetected: kpi.history.at(-1)?.period ?? "",
      owner: kpi.owner,
      recommendedAction:
        level === "red"
          ? "Escalate to Executive Management and agree an immediate corrective action."
          : "Department manager to agree a corrective action plan and monitor closely.",
      escalationLevel: level === "red" ? "Executive Management" : "Department Manager",
      status: "Active",
    }));
}

export function useLiveRisks(): Risk[] {
  const liveKpis = useLiveKpis();
  return useMemo(() => risksFromKpis(liveKpis), [liveKpis]);
}
