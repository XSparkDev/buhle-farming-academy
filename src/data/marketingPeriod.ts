/** The month a Marketing report covers. The due date is only the deadline: the
 *  period runs to the last day of that month. */
import type { MarketingReport } from "../types/marketing";

export function periodEnd(report: Pick<MarketingReport, "dueDate">): string {
  const [year, month] = report.dueDate.split("-").map(Number);
  if (!year || !month) return report.dueDate;
  return `${report.dueDate.slice(0, 7)}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
}

/** A blank date is left for the required-field rules to deal with. */
export function inPeriod(report: Pick<MarketingReport, "startDate" | "dueDate">, date: string): boolean {
  if (!date || !report.startDate || !report.dueDate) return true;
  return date >= report.startDate && date <= periodEnd(report);
}

/** The report with only this period's dated rows, so a row from another month
 *  can be kept on screen without being counted in this month's KPIs. */
export function withinPeriod(report: MarketingReport): MarketingReport {
  return {
    ...report,
    enquiries: { ...report.enquiries, records: report.enquiries.records.filter((r) => inPeriod(report, r.dateReceived)) },
    campaigns: { ...report.campaigns, records: report.campaigns.records.filter((r) => inPeriod(report, r.startDate)) },
    website: { ...report.website, records: report.website.records.filter((r) => inPeriod(report, r.startDate)) },
  };
}
