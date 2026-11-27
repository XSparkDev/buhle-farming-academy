import { describe, expect, it } from "vitest";
import { migrateBdReport, type LegacyBdReport } from "./businessDevelopmentMigration";
import { createBlankBdReport, createDemoBdDraft, DEFAULT_BD_CONFIG } from "./businessDevelopmentSeed";
import { contactsThisQuarter } from "./businessDevelopmentEngine";
import { validateBdReport } from "./businessDevelopmentValidation";

function oldDraft(): LegacyBdReport {
  const report = createBlankBdReport({ cycleId: "c", reportingPeriod: "October 2026", dueDate: "2026-10-31" });
  const envelope = { commentary: "", notApplicable: false };
  return {
    ...report,
    proposals: {
      ...envelope,
      commentary: "My proposal notes",
      proposals: [
        { id: "p1", client: "Green Farms", dateSubmitted: "2026-09-02", proposalValue: 500, owner: "Z", status: "Won", whatWasWon: "Training" },
        { id: "p2", client: "Blue Dairy", dateSubmitted: "2026-09-03", proposalValue: 200, owner: "Z", status: "Under Review" },
        { id: "p3", client: "Old Mill", dateSubmitted: "2026-09-04", proposalValue: 100, owner: "Z", status: "Withdrawn" },
      ],
    },
    newBusiness: {
      ...envelope,
      newBusiness: [
        { id: "w1", client: "Green Farms", proposalId: "p1", awardDate: "2026-10-03", wonValue: 500, owner: "Z", businessCategory: "Training" },
        { id: "w2", client: "Red Barn", awardDate: "2026-10-04", wonValue: 900, owner: "Z", businessCategory: "Agriculture", businessService: "Fencing" },
      ],
    },
  };
}

describe("moving an old four-step draft to two steps", () => {
  it("turns proposals into leads with a stage", () => {
    const leads = migrateBdReport(oldDraft()).leads.leads;
    expect(leads.map((l) => [l.organisation, l.status, l.proposalStage])).toEqual([
      ["Green Farms", "Converted", "Won"],
      ["Blue Dairy", "Proposal", "Under review"],
      ["Old Mill", "Proposal", "Lost"],
      ["Red Barn", "Converted", ""],
    ]);
    expect(leads[2].lostReason).toBe("Withdrawn");
  });

  it("turns new business into a linked project carrying category and award date", () => {
    const migrated = migrateBdReport(oldDraft());
    const projects = migrated.opportunities.opportunities;
    expect(projects.map((p) => [p.client, p.businessCategory, p.awardDate, p.estimatedValue])).toEqual([
      ["Green Farms", "Training", "2026-10-03", 500],
      ["Red Barn", "Agriculture", "2026-10-04", 900],
    ]);
    for (const project of projects) {
      expect(migrated.leads.leads.some((l) => l.id === project.sourceLeadId)).toBe(true);
    }
    expect(migrated.leads.commentary).toBe("My proposal notes");
    expect("proposals" in migrated).toBe(false);
    expect("newBusiness" in migrated).toBe(false);
  });

  it("reuses a project already carried forward instead of making another", () => {
    const old = oldDraft();
    old.opportunities.opportunities = [
      { id: "o1", opportunityName: "Training", client: "Green Farms", dateCreated: "2026-10-01", estimatedValue: 500, stage: "Awaiting funding", owner: "Z", proposalId: "p1" } as never,
    ];
    const projects = migrateBdReport(old).opportunities.opportunities;
    expect(projects.filter((p) => p.client === "Green Farms")).toHaveLength(1);
    expect(projects[0]).toMatchObject({ id: "o1", awardDate: "2026-10-03" });
  });

  it("leaves a current draft untouched, and the migrated one passes the new rules", () => {
    const current = createDemoBdDraft();
    expect(migrateBdReport(current)).toBe(current);
    const result = validateBdReport(migrateBdReport(oldDraft()), { config: DEFAULT_BD_CONFIG, today: new Date("2026-10-07") });
    expect(result.issues.filter((i) => i.field.includes("Proposal"))).toEqual([]);
  });

  it("gives older contacts a time of 00:00 and keeps them counting", () => {
    const old = createBlankBdReport({ cycleId: "c", reportingPeriod: "October 2026", dueDate: "2026-10-31" });
    old.opportunities.opportunities = [
      { id: "o1", opportunityName: "A", client: "A", dateCreated: "2026-09-01", estimatedValue: 1, stage: "Implementation", owner: "Z", contacts: [{ date: "2026-10-01", channel: "Email" }] },
    ];
    const migrated = migrateBdReport(old);

    expect(migrated.opportunities.opportunities[0].contacts![0]).toMatchObject({ time: "00:00", date: "2026-10-01", id: "o1-contact-0" });
    expect(contactsThisQuarter(migrated.opportunities.opportunities[0], new Date("2026-10-07"))).toBe(1);
    expect(migrateBdReport(migrated)).toBe(migrated);
  });
});
