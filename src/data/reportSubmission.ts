/**
 * What is said and recorded when a project report is submitted, whether by
 * Quick submit, by undoing it, or by typing the date into the report table.
 */
import type { AuditAction } from "../types/hr";
import type { Opportunity } from "../types/businessDevelopment";
import { reportRowsFor } from "./businessDevelopmentEngine";
import { formatDate, formatTimestamp } from "./format";

export type ReportAuditKind = "quick" | "undo" | "manual";

export const REPORT_AUDIT: Record<ReportAuditKind, { action: AuditAction; label: string }> = {
  quick: { action: "bd_report_quick_submitted", label: "Report quick-submitted" },
  undo: { action: "bd_report_quick_submit_undone", label: "Report quick-submit undone" },
  manual: { action: "bd_report_date_entered", label: "Report submitted date entered" },
};

export interface ReportAuditEvent {
  kind: ReportAuditKind;
  projectId: string;
  projectName: string;
  rowId: string;
  reportType: string;
  period: string;
  dueDate: string;
  /** The date on the report row (yyyy-mm-dd). */
  submittedDate: string;
  /** When the action was taken. It also tells one action from the next. */
  at: string;
}

export const isLate = (event: Pick<ReportAuditEvent, "submittedDate" | "dueDate">) =>
  Boolean(event.dueDate) && event.submittedDate > event.dueDate;

/** The cadence and the month the report falls due, e.g. "Quarterly, Sept 2026". */
export function reportPeriod(frequency: string | undefined, dueDate: string): string {
  const due = new Date(`${dueDate}T00:00:00`);
  const month = Number.isNaN(due.getTime())
    ? ""
    : due.toLocaleDateString("en-ZA", { month: "short", year: "numeric" });
  return [frequency, month].filter(Boolean).join(", ");
}

/**
 * The date and time of submission. Quick submit stamps both. A date typed by
 * hand has no time of its own, so the time it was entered is given separately.
 */
const submittedWhen = (event: ReportAuditEvent) =>
  event.kind === "manual"
    ? `${formatDate(event.submittedDate)} (entered ${formatTimestamp(event.at)})`
    : formatTimestamp(event.at);

export function quickSubmitToast(event: ReportAuditEvent): string {
  return `Report submitted: ${event.projectName}, ${event.reportType} (${event.period}), ${formatTimestamp(event.at)}${
    isLate(event) ? " (late)" : ""
  }`;
}

export function reportAuditSummary(event: ReportAuditEvent): string {
  const submitted = event.kind === "undo" ? `had been submitted ${formatTimestamp(event.at)}` : `submitted ${submittedWhen(event)}`;
  return `${REPORT_AUDIT[event.kind].label}: ${event.projectName}, ${event.reportType} (${event.period}). Due ${formatDate(
    event.dueDate
  )}, ${submitted}, ${isLate(event) ? "late" : "on time"}.`;
}

/** One id per action, so the same action can never be written twice. */
export const reportAuditId = (event: ReportAuditEvent) =>
  `report-${event.kind}-${event.projectId}-${event.rowId}-${event.submittedDate}-${event.at}`;

/** Reports given a new submitted date between two saved versions of a project. */
export function enteredReportDates(before: Opportunity | undefined, after: Opportunity, at: string): ReportAuditEvent[] {
  const previous = new Map(reportRowsFor(before?.reporting).map((row) => [row.id, row.submittedDate]));
  return reportRowsFor(after.reporting)
    .filter((row) => row.submittedDate && row.submittedDate !== previous.get(row.id))
    .map((row) => ({
      kind: "manual" as const,
      projectId: after.id,
      projectName: after.opportunityName || after.client || "Untitled project",
      rowId: row.id,
      reportType: row.reportType,
      period: reportPeriod(after.reporting?.frequency, row.dueDate),
      dueDate: row.dueDate,
      submittedDate: row.submittedDate!,
      at,
    }));
}
