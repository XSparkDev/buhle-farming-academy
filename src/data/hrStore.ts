// HR demonstration data layer.
//
// CONFIRMED KPI: Staff Turnover Rate.
//   Source: [HD-Q3] "KPI Calc 2026" R5 — formal definition "Exits / Avg Headcount",
//   documented goal 0.12 (12%). The department's own "Turnover Rate 2025/2026"
//   sheets compute it differently in practice: Terminations / Starting Headcount.
//   Neither source resolves this discrepancy — the KPI Calc sheet itself even
//   contains two different Q1 2026 starting-headcount figures (51 vs 52) across
//   its own sheets. Per that ambiguity, this module calculates BOTH formulas
//   from the same underlying employee roster (no invented data) and exposes
//   both: the formal Avg Headcount figure drives the dashboard KPI card
//   (matching the named "KPI Calc 2026" documentation), the historical
//   Starting Headcount figure is preserved as reference information. The
//   pre-existing system target of 8% did not match the source's documented
//   goal of 12% — corrected here to 12%, citing [HD-Q3] KPI Calc 2026 R5.
//
// NOT a confirmed KPI: Staff Absenteeism Rate.
//   "Staff Absenteeism Rate" does not appear anywhere in the HR KPI
//   documentation ([HD-Q3] "KPI Calc 2026" or any other sheet). It exists only
//   as a pre-built KPI in the dashboard's original demo data and in the Quick
//   Questionnaire's own preamble (text describing what the pre-existing
//   software already tracked, not a departmental requirement). The HR
//   Manager's own answer states Praxima "does not track absenteeism" [HQ Q1].
//   Kept here as functioning demonstration capability per instruction, but
//   explicitly NOT represented as a confirmed departmental KPI — see the
//   "Formula & Source Notes" panel in HrDataEntry.tsx.
import type { Kpi } from "../types";
import { loadJson, saveJson, saveJsonSilently } from "./storage";

export type EmployeeStatus = "Active" | "Exited";
export type Gender = "Female" | "Male";
// "Youth" (18-29) is the organisation's own terminology, taken from [HD-Q3]
// Sheet6's Employment Tax Incentive rows ("% of eligible young employees
// (18-29)") — reused here as the configurable "underrepresented group"
// example for the Diversity KPIs rather than inventing a race/ethnicity
// category with no documented basis (ISO 30415:2021 leaves this
// organisation-defined).
export type AgeGroup = "Youth" | "Adult";

export interface Employee {
  id: string;
  name: string;
  status: EmployeeStatus;
  startDate: string; // ISO date
  exitDate?: string; // ISO date, required if status is Exited
  exitReason?: string;
  // Required by the Diversity Ratio / Underrepresented Group % KPIs only —
  // not collected for Turnover/Absenteeism, which is why they weren't here
  // before this KPI was added.
  gender?: Gender;
  ageGroup?: AgeGroup;
}

export interface AttendanceEntry {
  id: string;
  period: string; // "YYYY-MM"
  scheduledDays: number;
  absentDays: number;
  notes?: string;
}

const EMPLOYEES_KEY = "buhle_hr_employees_v1";
const ATTENDANCE_KEY = "buhle_hr_attendance_v1";

// Realistic, fictional demonstration dataset — individual names, dates and
// exit reasons are invented for this prototype and do not represent real
// Buhle Farmers Academy staff. Cross-checked programmatically against every
// name in the HR source submissions to eliminate accidental overlap.
// Fields are limited to what the confirmed Turnover Rate KPI actually
// requires (status, start date, exit date) plus a name for demo usability —
// division/position were removed as they are not read by any KPI
// calculation and are not required by a documented HR requirement.
const SEED_EMPLOYEES: Employee[] = [
  { id: "e1", name: "Bongani Radebe", status: "Active", startDate: "2019-03-01", gender: "Male", ageGroup: "Adult" },
  { id: "e2", name: "Precious Sithole", status: "Active", startDate: "2022-06-15", gender: "Female", ageGroup: "Youth" },
  { id: "e3", name: "Nokuthula Mthembu", status: "Active", startDate: "2018-02-10", gender: "Female", ageGroup: "Adult" },
  { id: "e4", name: "Tumelo Mokgosi", status: "Active", startDate: "2020-09-01", gender: "Female", ageGroup: "Adult" },
  { id: "e5", name: "Johan Botha", status: "Active", startDate: "2015-01-12", gender: "Male", ageGroup: "Adult" },
  { id: "e6", name: "Freedom Chauke", status: "Active", startDate: "2021-04-01", gender: "Male", ageGroup: "Youth" },
  { id: "e7", name: "Elias Mabizela", status: "Exited", startDate: "2019-05-01", exitDate: "2026-04-18", exitReason: "Resignation", gender: "Male", ageGroup: "Adult" },
  { id: "e8", name: "Given Shabangu", status: "Active", startDate: "2022-11-01", gender: "Male", ageGroup: "Youth" },
  { id: "e9", name: "Patrick Ngcobo", status: "Exited", startDate: "2017-01-01", exitDate: "2026-02-14", exitReason: "Contract Expired", gender: "Male", ageGroup: "Adult" },
  { id: "e10", name: "Refilwe Ramabulana", status: "Active", startDate: "2023-02-01", gender: "Female", ageGroup: "Youth" },
  { id: "e11", name: "Andile Zwane", status: "Active", startDate: "2020-07-01", gender: "Male", ageGroup: "Adult" },
  { id: "e12", name: "Doreen Skosana", status: "Exited", startDate: "2021-03-01", exitDate: "2026-06-05", exitReason: "Contract Expired", gender: "Female", ageGroup: "Adult" },
  { id: "e13", name: "Mandla Cele", status: "Active", startDate: "2019-08-01", gender: "Male", ageGroup: "Adult" },
  { id: "e14", name: "Precious Ngobeni", status: "Active", startDate: "2026-06-15", gender: "Female", ageGroup: "Youth" },
  { id: "e15", name: "Vusi Hadebe", status: "Active", startDate: "2018-06-01", gender: "Male", ageGroup: "Adult" },
  { id: "e16", name: "Sarah Mabaso", status: "Active", startDate: "2022-01-15", gender: "Female", ageGroup: "Adult" },
  { id: "e17", name: "Prudence Khoathane", status: "Exited", startDate: "2020-04-01", exitDate: "2026-06-12", exitReason: "Resignation", gender: "Female", ageGroup: "Adult" },
  { id: "e18", name: "Vincent Malatji", status: "Active", startDate: "2019-05-27", gender: "Male", ageGroup: "Adult" },
  { id: "e19", name: "Kabelo Tshabalala", status: "Active", startDate: "2021-08-14", gender: "Male", ageGroup: "Youth" },
  { id: "e20", name: "Nonhlanhla Dube", status: "Active", startDate: "2023-05-15", gender: "Female", ageGroup: "Adult" },
  { id: "e21", name: "Thandeka Nxumalo", status: "Active", startDate: "2020-10-01", gender: "Female", ageGroup: "Adult" },
  { id: "e22", name: "Kagiso Ramaphosa", status: "Active", startDate: "2026-08-01", gender: "Male", ageGroup: "Youth" },
  { id: "e23", name: "Nkosana Mahlaba", status: "Exited", startDate: "2019-05-01", exitDate: "2026-09-10", exitReason: "Resignation", gender: "Male", ageGroup: "Adult" },
  { id: "e24", name: "Zanele Khoza", status: "Active", startDate: "2016-04-01", gender: "Female", ageGroup: "Adult" },
  { id: "e25", name: "Palesa Motaung", status: "Active", startDate: "2021-04-13", gender: "Female", ageGroup: "Youth" },
  { id: "e26", name: "Nomsa Buthelezi", status: "Active", startDate: "2016-04-11", gender: "Female", ageGroup: "Adult" },
  { id: "e27", name: "Thulani Mnguni", status: "Exited", startDate: "2018-02-01", exitDate: "2026-08-22", exitReason: "Retrenchment", gender: "Male", ageGroup: "Adult" },
  { id: "e28", name: "Sibongile Tebeila", status: "Active", startDate: "2021-05-17", gender: "Female", ageGroup: "Adult" },
  { id: "e29", name: "Kingsley Mokoena", status: "Active", startDate: "2025-03-10", gender: "Male", ageGroup: "Adult" },
];

const SEED_ATTENDANCE: AttendanceEntry[] = [
  { id: "a1", period: "2026-04", scheduledDays: 500, absentDays: 28 },
  { id: "a2", period: "2026-05", scheduledDays: 495, absentDays: 31 },
  { id: "a3", period: "2026-06", scheduledDays: 480, absentDays: 42 },
  { id: "a4", period: "2026-07", scheduledDays: 470, absentDays: 39 },
  { id: "a5", period: "2026-08", scheduledDays: 475, absentDays: 45 },
  { id: "a6", period: "2026-09", scheduledDays: 460, absentDays: 41 },
];

export function loadEmployees(): Employee[] {
  const stored = loadJson<Employee[]>(EMPLOYEES_KEY);
  if (stored !== null) return stored;
  saveJsonSilently(EMPLOYEES_KEY, SEED_EMPLOYEES);
  return SEED_EMPLOYEES;
}

export function saveEmployees(employees: Employee[]): void {
  saveJson(EMPLOYEES_KEY, employees);
}

export function resetEmployees(): Employee[] {
  saveJson(EMPLOYEES_KEY, SEED_EMPLOYEES);
  return SEED_EMPLOYEES;
}

export function loadAttendance(): AttendanceEntry[] {
  const stored = loadJson<AttendanceEntry[]>(ATTENDANCE_KEY);
  if (stored !== null) return stored;
  saveJsonSilently(ATTENDANCE_KEY, SEED_ATTENDANCE);
  return SEED_ATTENDANCE;
}

export function saveAttendance(entries: AttendanceEntry[]): void {
  saveJson(ATTENDANCE_KEY, entries);
}

export function resetAttendance(): AttendanceEntry[] {
  saveJson(ATTENDANCE_KEY, SEED_ATTENDANCE);
  return SEED_ATTENDANCE;
}

export function resetHrData(): void {
  resetEmployees();
  resetAttendance();
}

// --- Calculations -----------------------------------------------------

function quarterOf(dateIso: string): { year: number; q: number } {
  const d = new Date(dateIso + "T00:00:00");
  return { year: d.getFullYear(), q: Math.floor(d.getMonth() / 3) + 1 };
}

function quarterKey(year: number, q: number): string {
  return `${year}-Q${q}`;
}

function quarterStart(year: number, q: number): Date {
  return new Date(year, (q - 1) * 3, 1);
}

function quarterEnd(year: number, q: number): Date {
  return new Date(year, (q - 1) * 3 + 3, 0, 23, 59, 59);
}

function headcountAt(employees: Employee[], asOf: Date): number {
  return employees.filter((e) => {
    const hired = new Date(e.startDate + "T00:00:00");
    if (hired > asOf) return false;
    if (e.status === "Exited" && e.exitDate) {
      const exited = new Date(e.exitDate + "T00:00:00");
      if (exited < asOf) return false;
    }
    return true;
  }).length;
}

function terminationsIn(employees: Employee[], year: number, q: number): number {
  return employees.filter((e) => {
    if (!e.exitDate) return false;
    const { year: ey, q: eq } = quarterOf(e.exitDate);
    return ey === year && eq === q;
  }).length;
}

export interface TurnoverQuarter {
  period: string;
  terminations: number;
  startingHeadcount: number;
  endingHeadcount: number;
  avgHeadcount: number;
  /** Formal definition per [HD-Q3] KPI Calc 2026 R5: Exits ÷ Avg Headcount. */
  formalRate: number;
  /** Historical/practice definition per [HD-Q3] Turnover Rate sheets: Terminations ÷ Starting Headcount. */
  historicalRate: number;
}

/** Computes both the formal (Avg Headcount) and historical (Starting
 * Headcount) turnover definitions from the same employee roster — the source
 * documents do not resolve which is authoritative, so both are calculated
 * rather than one being silently discarded. */
export function computeTurnoverQuarters(employees: Employee[], quarters: { year: number; q: number }[]): TurnoverQuarter[] {
  return quarters.map(({ year, q }) => {
    const startingHeadcount = headcountAt(employees, new Date(quarterStart(year, q).getTime() - 1));
    const endingHeadcount = headcountAt(employees, quarterEnd(year, q));
    const avgHeadcount = (startingHeadcount + endingHeadcount) / 2;
    const terminations = terminationsIn(employees, year, q);
    const formalRate = avgHeadcount > 0 ? Math.round((terminations / avgHeadcount) * 10000) / 100 : 0;
    const historicalRate = startingHeadcount > 0 ? Math.round((terminations / startingHeadcount) * 10000) / 100 : 0;
    return { period: quarterKey(year, q), terminations, startingHeadcount, endingHeadcount, avgHeadcount, formalRate, historicalRate };
  });
}

export function computeAbsenteeismSeries(entries: AttendanceEntry[]) {
  return [...entries]
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((e) => ({
      period: e.period,
      value: e.scheduledDays > 0 ? Math.round((e.absentDays / e.scheduledDays) * 10000) / 100 : 0,
    }));
}

const TURNOVER_QUARTERS = [
  { year: 2026, q: 1 },
  { year: 2026, q: 2 },
  { year: 2026, q: 3 },
];

/** Merges live-calculated HR KPI values into an existing KPI array. Every
 * other KPI (department, id, etc.) passes through unchanged. */
export function buildLiveHrKpis(baseKpis: Kpi[]): Kpi[] {
  const employees = loadEmployees();
  const attendance = loadAttendance();

  const turnoverQuarters = computeTurnoverQuarters(employees, TURNOVER_QUARTERS);
  const absenteeismSeries = computeAbsenteeismSeries(attendance);

  return baseKpis.map((kpi) => {
    // No employees on the roster means no turnover figure yet (not 0%).
    if (kpi.id === "kpi-turnover" && employees.length > 0 && turnoverQuarters.length > 0) {
      const latest = turnoverQuarters[turnoverQuarters.length - 1];
      const prev = turnoverQuarters.length > 1 ? turnoverQuarters[turnoverQuarters.length - 2] : latest;
      return {
        ...kpi,
        currentValue: latest.formalRate,
        previousValue: prev.formalRate,
        history: turnoverQuarters.map((s) => ({ period: s.period, value: s.formalRate })),
        insight: `Formal definition (Exits ÷ Avg Headcount, [HD-Q3] KPI Calc 2026): ${latest.terminations} exits ÷ avg headcount ${latest.avgHeadcount} = ${latest.formalRate}% for ${latest.period}. Historical/practice definition (÷ Starting Headcount ${latest.startingHeadcount}): ${latest.historicalRate}%. Source documents do not resolve which is authoritative.`,
      };
    }
    if (kpi.id === "kpi-absenteeism" && absenteeismSeries.length > 0) {
      const latest = absenteeismSeries[absenteeismSeries.length - 1];
      const prev = absenteeismSeries.length > 1 ? absenteeismSeries[absenteeismSeries.length - 2] : latest;
      return {
        ...kpi,
        currentValue: latest.value,
        previousValue: prev.value,
        history: absenteeismSeries,
        insight: `Not a formally confirmed HR KPI — no HR document defines it (HR Manager: Praxima "does not track absenteeism"). Calculated from ${latest.period} attendance records: ${latest.value}% of scheduled person-days absent, pending HR confirmation.`,
      };
    }
    return kpi;
  });
}
