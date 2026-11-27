import { describe, expect, it } from "vitest";
import { createDemoMarketingDraft } from "./marketingDemo";
import { computeMarketingKpis } from "./marketingEngine";
import { periodEnd } from "./marketingPeriod";
import { blankCampaignRecord, blankEnquiryRecord, blankPartnershipRecord, DEFAULT_MARKETING_CONFIG, MARKETING_SUBMISSION_KPIS } from "./marketingSeed";
import { tidyCampaign, tidyEnquiry, tidyPartnership } from "./marketingTidy";

describe("slips are fixed on save", () => {
  it("swaps dates that are the wrong way round", () => {
    const { record, fixes } = tidyCampaign({ ...blankCampaignRecord(), startDate: "2026-09-20", endDate: "2026-09-02" });
    expect([record.startDate, record.endDate]).toEqual(["2026-09-02", "2026-09-20"]);
    expect(fixes.join()).toMatch(/swapped/);
    expect(tidyPartnership({ ...blankPartnershipRecord(), startDate: "2026-09-02", endDate: "" }).fixes).toEqual([]);
  });

  it("removes minus signs and a zero reach target", () => {
    const { record } = tidyCampaign({ ...blankCampaignRecord(), spend: -500, reachTarget: 0 });
    expect(record.spend).toBe(500);
    expect(record.reachTarget).toBeNull();
  });

  it("fills a missing outcome date and never puts it before the enquiry", () => {
    const base = { ...blankEnquiryRecord(), dateReceived: "2026-09-10", outcome: "Enrolled" as const };
    expect(tidyEnquiry(base, new Date("2026-09-15T12:00:00")).record.outcomeDate).toBe("2026-09-15");
    expect(tidyEnquiry({ ...base, outcomeDate: "2026-09-01" }).record.outcomeDate).toBe("2026-09-10");
  });
});

describe("rows from another month", () => {
  it("ends the period on the last day of the month", () => {
    expect(periodEnd({ dueDate: "2026-09-20" })).toBe("2026-09-30");
    expect(periodEnd({ dueDate: "2028-02-10" })).toBe("2028-02-29");
  });

  it("keeps them on screen but leaves them out of the month's KPIs", () => {
    const report = createDemoMarketingDraft();
    const count = () =>
      computeMarketingKpis(report, MARKETING_SUBMISSION_KPIS, DEFAULT_MARKETING_CONFIG).entries.find((e) => e.kpiId === "kpi-enquiries")!.value;
    const before = count();
    report.enquiries.records.push({ ...report.enquiries.records[0], id: "late", cell: "0825550999", dateReceived: "2026-11-25" });

    expect(count()).toBe(before);
    expect(report.enquiries.records).toHaveLength(11);
  });
});
