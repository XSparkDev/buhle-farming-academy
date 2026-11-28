import { useEffect, useMemo, useRef, useState } from "react";
import { DEMO_KPIS, DEMO_RISKS } from "./demoData";
import { buildLiveHrKpis } from "./hrStore";
import { buildLiveFinanceKpis } from "./financeStore";
import { buildTierAHrKpis } from "./hrKpiExtras";
import { getStatus } from "./kpiEngine";
import { getKpiSnapshots, getKpiThresholds } from "./storage";
import { useAuth } from "../auth/AuthContext";
import { canPublishKpiDepartment, canReadFinanceData, canReadHrData } from "../auth/permissions";
import { supabase } from "../lib/supabase";
import type { Json } from "../lib/database.types";
import type { Kpi, Risk, Role } from "../types";

/** KPIs for a role. Departments whose raw records the role may read are calculated
 * live from those records; the other departments' KPIs come from the snapshots that
 * department publishes (kpi_snapshots) — so e.g. the Board sees HR/Finance KPIs
 * without ever being able to read individual staff or finance records. */
export function computeLiveKpis(roles: Role[], applyOverrides = true): Kpi[] {
  const hrLive = canReadHrData(roles);
  const finLive = canReadFinanceData(roles);

  let base: Kpi[] = DEMO_KPIS;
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
  // Admin-set target/threshold overrides apply to every KPI, live or published.
  // Snapshots are published without overrides so removing an override takes effect everywhere.
  const overrides = getKpiThresholds();
  return applyOverrides && overrides.size ? result.map((k) => (overrides.has(k.id) ? { ...k, ...overrides.get(k.id) } : k)) : result;
}

/** Returns the KPIs for the signed-in role (see computeLiveKpis), plus the extra HR
 * KPIs built on recognised methodology (Tier A — see hrKpiExtras.ts). Recomputes
 * whenever HR/Finance data is saved anywhere in the app. */
export function useLiveKpis(): Kpi[] {
  const { user } = useAuth();
  const roles = user?.roles;
  const rolesKey = roles?.join(",");
  const [kpis, setKpis] = useState<Kpi[]>(() => (roles ? computeLiveKpis(roles) : DEMO_KPIS));

  useEffect(() => {
    if (!roles) return;
    const handler = () => setKpis(computeLiveKpis(roles));
    handler();
    window.addEventListener("buhle-data-changed", handler);
    return () => window.removeEventListener("buhle-data-changed", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rolesKey tracks the roles' contents
  }, [rolesKey]);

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

// Only risks linked to a KPI that is genuinely calculated from stored,
// user-editable data — not every KPI id that happens to appear in the
// merged liveKpis array (most of which just pass through DEMO_KPIS
// unchanged). Recomputing level for those untouched KPIs would have an
// unintended side effect: it surfaces a pre-existing inconsistency in the
// original demo data (e.g. Marketing's "Declining enquiries" risk was
// hand-set to amber, but its linked KPI's own stored thresholds actually
// evaluate to red) that predates this work and is out of scope to silently
// change here — that department's risk display must stay exactly as it was.
const LIVE_RISK_KPI_IDS = new Set([
  "kpi-turnover", "kpi-absenteeism",
  "kpi-revenue", "kpi-surplus", "kpi-funding", "kpi-finance-cashflow",
]);

/** Returns DEMO_RISKS with currentValue/target/threshold/level refreshed from
 * the live KPI each risk links to via kpiId, for the KPIs in
 * LIVE_RISK_KPI_IDS only — otherwise the Risk Centre and Executive Overview
 * kept showing stale pre-existing figures (e.g. a fixed R4,820,000 for the
 * Revenue decline risk) even after the Finance/HR dashboards themselves
 * moved to live-calculated values, a real cross-page inconsistency. Any
 * already-Resolved risk, and any risk for a KPI not in the whitelist, pass
 * through unchanged. `level` is recomputed with the same getStatus()
 * function the KPI card itself uses, so the two can never disagree. */
export function useLiveRisks(): Risk[] {
  const liveKpis = useLiveKpis();
  return useMemo(
    () =>
      DEMO_RISKS.map((risk) => {
        if (risk.status === "Resolved") return risk;
        if (!LIVE_RISK_KPI_IDS.has(risk.kpiId)) return risk;
        const kpi = liveKpis.find((k) => k.id === risk.kpiId);
        if (!kpi) return risk;
        return {
          ...risk,
          currentValue: kpi.currentValue,
          target: kpi.target,
          threshold: kpi.amberThreshold,
          level: getStatus(kpi),
        };
      }),
    [liveKpis]
  );
}
