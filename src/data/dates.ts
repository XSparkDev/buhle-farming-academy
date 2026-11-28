// Date and reporting-period helpers shared by the forms, the corrective-action
// status, and the notifications bell. Everything works on the user's local
// calendar date ("today"), never a fixed demo date.

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const QUARTER_RE = /^(\d{4})-Q([1-4])$/;
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export type PeriodKind = "month" | "quarter";

/** Today as YYYY-MM-DD in local time. */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Whole days from today until the given YYYY-MM-DD date (negative when it has passed). */
export function daysUntil(dateIso: string, today = todayIso()): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(dateIso) - toUtc(today)) / 86400000);
}

export function currentMonth(today = todayIso()): string {
  return today.slice(0, 7);
}
export function currentQuarter(today = todayIso()): string {
  return `${today.slice(0, 4)}-Q${Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1}`;
}

/** The last month / quarter that has fully ended. */
export function lastCompletedPeriod(kind: PeriodKind, today = todayIso()): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  if (kind === "month") return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const q = Math.floor((m - 1) / 3) + 1;
  return q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`;
}

/** Number of periods from a to b (b after a gives a positive number). */
export function periodsBetween(kind: PeriodKind, a: string, b: string): number {
  const idx = (p: string) => {
    const y = Number(p.slice(0, 4));
    return kind === "month" ? y * 12 + Number(p.slice(5, 7)) - 1 : y * 4 + Number(p.slice(6)) - 1;
  };
  return idx(b) - idx(a);
}

export function nextPeriod(kind: PeriodKind, period: string): string {
  const y = Number(period.slice(0, 4));
  if (kind === "month") {
    const m = Number(period.slice(5, 7));
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  }
  const q = Number(period.slice(6));
  return q === 4 ? `${y + 1}-Q1` : `${y}-Q${q + 1}`;
}

/** The date a period's figures are due: day `dueDay` of the month after it ends. */
export function periodDueDate(kind: PeriodKind, period: string, dueDay: number): string {
  const y = Number(period.slice(0, 4));
  const lastMonth = kind === "month" ? Number(period.slice(5, 7)) : Number(period.slice(6)) * 3;
  const dy = lastMonth === 12 ? y + 1 : y;
  const dm = lastMonth === 12 ? 1 : lastMonth + 1;
  return `${dy}-${String(dm).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;
}

export function formatPeriod(period: string): string {
  const m = MONTH_RE.exec(period);
  if (m) return `${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
  const q = QUARTER_RE.exec(period);
  if (q) return `Q${q[2]} ${q[1]}`;
  return period;
}

export function formatDate(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  return `${d} ${MONTH_NAMES[m - 1].slice(0, 3)} ${y}`;
}

/** Why a reporting period is not acceptable, or null when it is. Rejects impossible
 * months/quarters and periods that have not started yet (a future period would
 * become the "latest" one and take over the KPIs). */
export function periodProblem(period: string, kind: PeriodKind, today = todayIso()): string | null {
  if (kind === "month") {
    const m = MONTH_RE.exec(period);
    if (!m) return "Period must be a real month in YYYY-MM format, e.g. 2026-09.";
    if (Number(m[1]) < 2000) return "Period is too far in the past.";
    if (period > currentMonth(today)) return `Period cannot be later than the current month (${currentMonth(today)}).`;
    return null;
  }
  const q = QUARTER_RE.exec(period);
  if (!q) return "Period must be a quarter in YYYY-Qn format, e.g. 2026-Q3.";
  if (Number(q[1]) < 2000) return "Period is too far in the past.";
  if (period > currentQuarter(today)) return `Period cannot be later than the current quarter (${currentQuarter(today)}).`;
  return null;
}

/** Latest period in a list, ignoring anything malformed. */
export function latestPeriod(periods: (string | undefined)[], kind: PeriodKind): string | null {
  const re = kind === "month" ? MONTH_RE : QUARTER_RE;
  const valid = periods.filter((p): p is string => !!p && re.test(p)).sort();
  return valid.length ? valid[valid.length - 1] : null;
}
