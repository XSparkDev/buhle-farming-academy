import { describe, expect, it } from "vitest";
import { mockAnalyticsSnapshot } from "./marketingAnalytics";
import { DEFAULT_MARKETING_CONFIG, createBlankMarketingReport } from "./marketingSeed";
import { validateMarketingReport } from "./marketingValidation";
import type { ReportingFrequency } from "../types";

describe("demo analytics adapter", () => {
  it("returns a deterministic row for the same period", () => {
    const first = mockAnalyticsSnapshot("2026-09");
    const second = mockAnalyticsSnapshot("2026-09");
    expect(first).toEqual(second);
    expect(first).toHaveLength(1);
  });

  it("accepts a written month label as well as a YYYY-MM period", () => {
    const iso = mockAnalyticsSnapshot("2026-11");
    const label = mockAnalyticsSnapshot("November 2026");
    expect(label[0].startDate).toBe(iso[0].startDate);
    expect(label[0].endDate).toBe(iso[0].endDate);
  });

  it("produces a row the website register accepts", () => {
    const report = createBlankMarketingReport({
      cycleId: "cyc-marketing-analytics-test",
      reportingPeriod: "September 2026",
      frequency: "Monthly" as ReportingFrequency,
      startDate: "2026-09-01",
      dueDate: "2026-10-05",
    });
    report.website.records = mockAnalyticsSnapshot("2026-09");
    const result = validateMarketingReport(report, { config: DEFAULT_MARKETING_CONFIG });
    expect(result.bySection.website.issues).toEqual([]);
    expect(result.bySection.website.state).toBe("complete");
  });

  it("does not report traffic the enquiry register cannot reconcile", () => {
    const row = mockAnalyticsSnapshot("2026-09")[0];
    expect(row.sessions).toBeGreaterThanOrEqual(row.uniqueVisitors ?? 0);
    expect(row.sessions).toBeGreaterThanOrEqual(row.enquiriesFromSite ?? 0);
  });
});
