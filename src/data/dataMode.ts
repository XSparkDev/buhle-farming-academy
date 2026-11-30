/**
 * Sample or real data.
 *
 * "Sample" is the made-up figures the dashboard is demonstrated with. "Real"
 * starts with the same KPI definitions (names, owners, targets and limits) and
 * the same datasets to report, but no figures, risks, actions or drafts: only
 * what people enter appears.
 */
import { createContext, useContext } from "react";
import type { DataCollectionCycle, Kpi, ReportingFrequency } from "../types";

export type DataMode = "sample" | "real";

const STORAGE_KEY = "buhle.dataMode";

/** Remembered in this browser. Storage can be unavailable, e.g. when blocked. */
export function readDataMode(): DataMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "real" ? "real" : "sample";
  } catch {
    return "sample";
  }
}

export function storeDataMode(mode: DataMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // The choice then lasts until the page is refreshed.
  }
}

/** Absent where the mode cannot be changed, as in most automated tests. */
export const DataModeContext = createContext<{ mode: DataMode; setMode: (mode: DataMode) => void } | undefined>(
  undefined
);
export const useDataModeSwitch = () => useContext(DataModeContext);

export const NOTHING_SUBMITTED = "Nothing has been submitted yet.";

/** The definition of a KPI without any sample figure or sample commentary. */
export function withoutFigures(kpi: Kpi): Kpi {
  return {
    ...kpi,
    currentValue: 0,
    previousValue: 0,
    history: [],
    dataAvailable: false,
    // Commentary on a KPI that carried sample figures describes those figures.
    insight: kpi.dataAvailable === false ? kpi.insight : NOTHING_SUBMITTED,
  };
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const lastDay = (year: number, month: number) => new Date(year, month + 1, 0);

export const monthLabel = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

/**
 * The period that contains `today`. It is due on its last day, which is what the
 * app's own "next period" calculation expects.
 */
export function currentPeriod(frequency: ReportingFrequency, today: Date) {
  const year = today.getFullYear();
  const month = today.getMonth();
  const quarter = Math.floor(month / 3);
  const half = month < 6 ? 0 : 1;
  const range = (label: string, firstMonth: number, months: number) => ({
    reportingPeriod: label,
    startDate: isoDate(new Date(year, firstMonth, 1)),
    dueDate: isoDate(lastDay(year, firstMonth + months - 1)),
  });
  switch (frequency) {
    case "Quarterly":
      return range(`Q${quarter + 1} ${year}`, quarter * 3, 3);
    case "Per Cohort":
      return range(`Term ${quarter + 1} ${year}`, quarter * 3, 3);
    case "6 Months After Graduation":
      return range(`H${half + 1} ${year} Cohort`, half * 6, 6);
    case "Annually":
    case "Annually After Graduation":
      return range(`${year}`, 0, 12);
    case "Per Season": {
      // A season is named for the two years it runs across, from July.
      const first = month >= 6 ? year : year - 1;
      return {
        reportingPeriod: `${first}/${String(first + 1).slice(2)} Season`,
        startDate: `${first}-07-01`,
        dueDate: `${first + 1}-06-30`,
      };
    }
    default:
      return range(monthLabel(today), month, 1);
  }
}

/** One untouched cycle per dataset that is still collected. */
export function realCycles(cycles: DataCollectionCycle[], today: Date): DataCollectionCycle[] {
  return cycles
    .filter((c) => c.status !== "Closed")
    .map((c) => ({
      ...c,
      ...currentPeriod(c.frequency, today),
      status: "Open" as const,
      completionPct: 0,
      submissionDate: undefined,
      submittedBy: undefined,
      validationStatus: undefined,
      // The seeded notes are remarks about the sample.
      notes: undefined,
    }));
}
