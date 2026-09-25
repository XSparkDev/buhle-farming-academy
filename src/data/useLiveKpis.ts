import { useEffect, useMemo, useState } from "react";
import { DEMO_KPIS, DEMO_RISKS } from "./demoData";
import { buildLiveHrKpis } from "./hrStore";
import { buildLiveFinanceKpis } from "./financeStore";
import { buildTierAHrKpis } from "./hrKpiExtras";
import { getStatus } from "./kpiEngine";
import type { Kpi, Risk } from "../types";

function computeLiveKpis(): Kpi[] {
  const base = buildLiveFinanceKpis(buildLiveHrKpis(DEMO_KPIS));
  return [...base, ...buildTierAHrKpis()];
}

/** Returns DEMO_KPIS with the confirmed HR and Finance KPIs (kpi-absenteeism,
 * kpi-turnover, kpi-revenue, kpi-surplus, kpi-funding) recalculated from the
 * data entered in the HR/Finance data-entry sections, plus the additional
 * HR KPIs built on recognised methodology (Tier A — see hrKpiExtras.ts)
 * appended as new entries. Every other KPI is unchanged. Recomputes whenever
 * HR/Finance data is saved anywhere in the app. */
export function useLiveKpis(): Kpi[] {
  const [kpis, setKpis] = useState<Kpi[]>(() => computeLiveKpis());

  useEffect(() => {
    const handler = () => setKpis(computeLiveKpis());
    window.addEventListener("buhle-data-changed", handler);
    return () => window.removeEventListener("buhle-data-changed", handler);
  }, []);

  return kpis;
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
