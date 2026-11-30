import { describe, expect, it } from "vitest";
import { averageDaysToFirstContact, countBy, enquiryFunnel } from "./marketingEngine";
import { blankEnquiryRecord } from "./marketingSeed";
import { normaliseCell, plausibleCell } from "./marketingValidation";

describe("Enquiries / Leads insights", () => {
  const records = [
    {
      ...blankEnquiryRecord(),
      id: "1",
      status: "New" as const,
      channel: "Website form" as const,
      province: "Gauteng",
      programmeInterest: "Student (Training)",
      dateReceived: "2026-11-01",
      outcome: "Enrolled" as const,
      statusChanges: [{ from: "", to: "New", at: "2026-11-03T08:00:00.000Z", by: "Zamo" }],
    },
  ];

  it("builds a funnel and counts by channel, province and programme", () => {
    expect(enquiryFunnel(records).find((s) => s.label === "New")?.value).toBe(1);
    expect(enquiryFunnel(records).find((s) => s.label === "Enrolled")?.value).toBe(1);
    expect(countBy(records, "channel")).toEqual([{ label: "Website form", value: 1 }]);
    expect(countBy(records, "province")[0].label).toBe("Gauteng");
    expect(countBy(records, "programmeInterest")[0].label).toBe("Student (Training)");
  });

  it("computes average days to first contact and normalises SA cell numbers", () => {
    // Reaching New is not a contact; the clock stops at Contacted.
    expect(averageDaysToFirstContact(records)).toBeNull();
    const contacted = {
      ...records[0],
      statusChanges: [...records[0].statusChanges, { from: "New", to: "Contacted", at: "2026-11-05T08:00:00.000Z", by: "Zamo" }],
    };
    expect(averageDaysToFirstContact([contacted])).toBe(2);
    expect(plausibleCell("082 123 4567")).toBe(true);
    expect(normaliseCell("082 123 4567")).toBe("+27821234567");
    expect(plausibleCell("123")).toBe(false);
  });
});
