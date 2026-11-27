/**
 * CSV column definition for the one Marketing register that accepts a file:
 * Website Activity.
 *
 * Website figures come from an analytics export rather than a person typing
 * them, so this is the only register with an import button. The parser reuses
 * the submission validation for website rows, which means a row that would be
 * refused at submission is refused at import with the same reason.
 */
import type { MarketingReport, WebsiteActivityRecord } from "../types/marketing";
import { coerceCsvRow, type CsvRegisterSpec } from "./csvRegister";
import { validateWebsite } from "./marketingValidation";
import { DEFAULT_MARKETING_CONFIG } from "./marketingSeed";

export function websiteCsvSpec(): CsvRegisterSpec<WebsiteActivityRecord> {
  // Aliases cover Google Analytics export headings. End date and Period are not
  // required columns because a daily export has only "Date": they are derived.
  const fields = [
    { key: "period", label: "Period", aliases: ["Month"], example: "2026-09" },
    { key: "startDate", label: "Start date", aliases: ["Date"], required: true, type: "date" as const, example: "2026-09-01" },
    { key: "endDate", label: "End date", type: "date" as const, example: "2026-09-30" },
    { key: "sessions", label: "Sessions", required: true, type: "number" as const, example: "3000" },
    { key: "uniqueVisitors", label: "Unique visitors", aliases: ["Visitors", "Users", "Total users"], required: true, type: "number" as const, example: "2500" },
    { key: "enquiriesFromSite", label: "Enquiries from site", aliases: ["Enquiries"], required: true, type: "number" as const, example: "40" },
    { key: "conversions", label: "Conversions", aliases: ["Key events", "Event count"], required: true, type: "number" as const, example: "12" },
    { key: "topLandingPage", label: "Top landing page", aliases: ["Landing page"] },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "marketing-website",
    label: "Website Activity",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      const record: WebsiteActivityRecord = {
        id: makeId(),
        createdAt: new Date().toISOString(),
        // A missing end date is the same day; a missing period is its month.
        period: String(data.period || String(data.startDate ?? "").slice(0, 7)),
        startDate: String(data.startDate ?? ""),
        endDate: String(data.endDate || data.startDate || ""),
        sessions: (data.sessions as number | null) ?? null,
        uniqueVisitors: (data.uniqueVisitors as number | null) ?? null,
        enquiriesFromSite: (data.enquiriesFromSite as number | null) ?? null,
        conversions: (data.conversions as number | null) ?? null,
        topLandingPage: String(data.topLandingPage ?? ""),
        notes: String(data.notes ?? ""),
      };

      // The same rule the section uses at submission decides whether an
      // imported row is acceptable, so the preview can never be more generous
      // than the submission gate.
      for (const issue of validateWebsite(
        { website: { records: [record] } } as MarketingReport,
        { config: DEFAULT_MARKETING_CONFIG }
      )) {
        issues.push({ field: issue.field.split(" - ").pop() ?? issue.field, message: issue.message });
      }
      if (issues.length > 0) return { issues };
      return { record };
    },
    serialise(record) {
      return {
        period: record.period,
        startDate: record.startDate,
        endDate: record.endDate,
        sessions: record.sessions,
        uniqueVisitors: record.uniqueVisitors,
        enquiriesFromSite: record.enquiriesFromSite,
        conversions: record.conversions,
        topLandingPage: record.topLandingPage,
        notes: record.notes,
      };
    },
  };
}
