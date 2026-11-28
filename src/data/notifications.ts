// What each signed-in user needs to act on, shown in the 🔔 panel:
//  - data submissions their department owes (from the schedule below), and
//  - corrective actions they are responsible for that are overdue or due soon.
// Worked out in the browser from data the user can already read, using today's
// date. Nothing is emailed; this is the in-app channel only.
import { canWriteDepartmentFigures, canWriteFinanceData, canWriteHrData } from "../auth/permissions";
import type { CorrectiveAction, Role } from "../types";
import { isDueSoon, isOverdue } from "./actionStatus";
import {
  daysUntil, formatDate, formatPeriod, lastCompletedPeriod, latestPeriod, nextPeriod,
  periodDueDate, periodsBetween, todayIso, type PeriodKind,
} from "./dates";
import { loadFinanceEntries } from "./financeStore";
import { getDeptKpiEntries } from "./storage";
import { loadAttendance } from "./hrStore";
import {
  benefitsCtcStore, benefitsUtilStore, complianceStore, engagementStore, enpsStore, payrollStore,
  salarySplitStore, trainingStore,
} from "./hrKpiExtras";

/** Monthly figures are due on this day of the following month. */
export const MONTHLY_DUE_DAY = 10;
/** Quarterly figures are due on this day of the month after the quarter ends. */
export const QUARTERLY_DUE_DAY = 15;
/** Upcoming submissions are flagged as "due soon" this many days ahead. */
const SOON_DAYS = 14;

interface Requirement {
  id: string;
  label: string; // e.g. "finance figures"
  kind: PeriodKind;
  canSubmit: (roles: Role[]) => boolean;
  periods: () => (string | undefined)[];
  path: string;
}

const deptPeriods = (kpiId: string) => getDeptKpiEntries().filter((e) => e.kpiId === kpiId).map((e) => e.period);

/** Everything a department is expected to submit, and how often. */
export const SUBMISSION_SCHEDULE: Requirement[] = [
  { id: "finance", label: "finance figures (budget vs actual)", kind: "month", canSubmit: canWriteFinanceData, periods: () => loadFinanceEntries().map((e) => e.period), path: "/finance" },
  { id: "attendance", label: "attendance figures", kind: "month", canSubmit: canWriteHrData, periods: () => loadAttendance().map((e) => e.period), path: "/hr" },
  { id: "payroll", label: "payroll run", kind: "month", canSubmit: canWriteHrData, periods: () => payrollStore.load().map((e) => e.period), path: "/hr" },
  { id: "enps", label: "eNPS survey", kind: "quarter", canSubmit: canWriteHrData, periods: () => enpsStore.load().map((e) => e.period), path: "/hr" },
  { id: "engagement", label: "engagement survey", kind: "quarter", canSubmit: canWriteHrData, periods: () => engagementStore.load().map((e) => e.period), path: "/hr" },
  { id: "training", label: "training figures", kind: "quarter", canSubmit: canWriteHrData, periods: () => trainingStore.load().map((e) => e.period), path: "/hr" },
  { id: "compliance", label: "policy compliance assessment", kind: "quarter", canSubmit: canWriteHrData, periods: () => complianceStore.load().map((e) => e.period), path: "/hr" },
  { id: "salary-split", label: "salary split", kind: "quarter", canSubmit: canWriteHrData, periods: () => salarySplitStore.load().map((e) => e.period), path: "/hr" },
  { id: "benefits-ctc", label: "benefits cost to company", kind: "quarter", canSubmit: canWriteHrData, periods: () => benefitsCtcStore.load().map((e) => e.period), path: "/hr" },
  { id: "benefits-util", label: "benefits utilisation", kind: "quarter", canSubmit: canWriteHrData, periods: () => benefitsUtilStore.load().map((e) => e.period), path: "/hr" },
  // Department figures with a monthly or quarterly period. Termly (Operations) and weekly
  // (mortality) figures have no fixed deadline, so they get no reminder.
  { id: "farm-revenue", label: "commercial farm revenue", kind: "month", canSubmit: (r) => canWriteDepartmentFigures(r, "farm"), periods: () => deptPeriods("kpi-farmrevenue"), path: "/farming" },
  { id: "enquiries", label: "student enquiries", kind: "month", canSubmit: (r) => canWriteDepartmentFigures(r, "marketing"), periods: () => deptPeriods("kpi-enquiries"), path: "/marketing" },
  { id: "conversion", label: "enquiry-to-enrolment conversion", kind: "month", canSubmit: (r) => canWriteDepartmentFigures(r, "marketing"), periods: () => deptPeriods("kpi-conversion"), path: "/marketing" },
  { id: "alumni", label: "alumni economically active rate", kind: "quarter", canSubmit: (r) => canWriteDepartmentFigures(r, "alumni"), periods: () => deptPeriods("kpi-alumni"), path: "/alumni" },
];

export type Urgency = "overdue" | "due-soon" | "upcoming";

export interface Notification {
  id: string;
  urgency: Urgency;
  title: string;
  detail: string;
  path: string;
  dueDate: string;
}

function submissionNotices(roles: Role[], today: string): Notification[] {
  const out: Notification[] = [];
  for (const req of SUBMISSION_SCHEDULE) {
    if (!req.canSubmit(roles)) continue;
    const expected = lastCompletedPeriod(req.kind, today);
    const latest = latestPeriod(req.periods(), req.kind);
    if (latest && latest >= expected) continue; // up to date
    const firstMissing = latest ? nextPeriod(req.kind, latest) : expected;
    const missing = periodsBetween(req.kind, firstMissing, expected) + 1;
    const due = periodDueDate(req.kind, firstMissing, req.kind === "month" ? MONTHLY_DUE_DAY : QUARTERLY_DUE_DAY);
    const days = daysUntil(due, today);
    const urgency: Urgency = days < 0 ? "overdue" : days <= SOON_DAYS ? "due-soon" : "upcoming";
    const unit = req.kind === "month" ? "months" : "quarters";
    const latestText = latest ? `latest entered: ${formatPeriod(latest)}` : "nothing entered yet";
    out.push({
      id: `submission-${req.id}`,
      urgency,
      title: `${formatPeriod(firstMissing)} ${req.label}`,
      detail: [
        urgency === "overdue" ? `Overdue since ${formatDate(due)}` : `Due ${formatDate(due)} (${days === 0 ? "today" : `in ${days} days`})`,
        latestText,
        missing > 1 ? `${missing} ${unit} missing` : "",
      ].filter(Boolean).join(" · "),
      path: req.path,
      dueDate: due,
    });
  }
  return out;
}

function actionNotices(roles: Role[], actions: CorrectiveAction[], today: string): Notification[] {
  const seesAll = roles.some((r) => r === "executive" || r === "admin" || r === "board");
  const path = roles.some((r) => r !== "board") ? "/actions" : "/";
  return actions
    .filter((a) => seesAll || (!!a.departmentRole && roles.includes(a.departmentRole)))
    .filter((a) => isOverdue(a, today) || isDueSoon(a, today))
    .map((a) => {
      const days = daysUntil(a.dueDate, today);
      const overdue = isOverdue(a, today);
      return {
        id: `action-${a.id}`,
        urgency: overdue ? "overdue" : "due-soon",
        title: a.description,
        detail: `${a.owner} · ${
          overdue
            ? `${-days} day${days === -1 ? "" : "s"} overdue (due ${formatDate(a.dueDate)})`
            : days === 0 ? "Due today" : `Due in ${days} day${days === 1 ? "" : "s"} (${formatDate(a.dueDate)})`
        }`,
        path,
        dueDate: a.dueDate,
      } satisfies Notification;
    });
}

const ORDER: Record<Urgency, number> = { overdue: 0, "due-soon": 1, upcoming: 2 };

export function computeNotifications(roles: Role[], actions: CorrectiveAction[], today = todayIso()): Notification[] {
  return [...submissionNotices(roles, today), ...actionNotices(roles, actions, today)].sort(
    (a, b) => ORDER[a.urgency] - ORDER[b.urgency] || a.dueDate.localeCompare(b.dueDate),
  );
}
