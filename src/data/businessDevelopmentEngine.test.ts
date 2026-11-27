import { describe, expect, it } from "vitest";
import {
  bdKpisNeedingExplanation,
  combineBdCommentary,
  computeBdKpis,
  convertedByNextAction,
  dueReports,
  groupProjectsByClient,
  projectPercent,
  snapPercent,
  stageForPercent,
  withSubmission,
  expectedReports,
  generateBdSectionCommentary,
  leadAttention,
  leadToProject,
  newBusinessProjects,
  projectForConvertedLead,
  overdueReports,
  previewBdStatus,
  reportRowsFor,
  projectReportRows,
  projectToLead,
  summariseOpportunities,
  withGeneratedCommentary,
} from "./businessDevelopmentEngine";
import { validateBdReport } from "./businessDevelopmentValidation";
import { reconcileRiskForKpi } from "./ewsEngine";
import { DEMO_RISKS } from "./demoData";
import {
  BD_SUBMISSION_KPIS,
  DEFAULT_BD_CONFIG,
  blankLead,
  blankOpportunity,
  createBlankBdReport,
  createDemoBdDraft,
} from "./businessDevelopmentSeed";
import { BD_KPI_IDS, type BdConfig, type BdReport } from "../types/businessDevelopment";

const TODAY = new Date("2026-10-07T12:00:00");

const blank = (): BdReport =>
  createBlankBdReport({
    cycleId: "cyc-test",
    reportingPeriod: "October 2026",
    dueDate: "2026-10-31",
  });

const compute = (report: BdReport, config: BdConfig = DEFAULT_BD_CONFIG) =>
  computeBdKpis(report, BD_SUBMISSION_KPIS, config, TODAY);

const valueOf = (report: BdReport, kpiId: string) =>
  compute(report).entries.find((e) => e.kpiId === kpiId)?.value;

describe("Business Development demo draft", () => {
  it("passes validation, so Zamo can submit the mock data as-is", () => {
    const result = validateBdReport(createDemoBdDraft(), { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.issues).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("derives every BD KPI from the two registers", () => {
    const draft = createDemoBdDraft();
    const computation = compute(draft);
    expect(computation.skipped).toEqual([]);
    expect(valueOf(draft, BD_KPI_IDS.newLeads)).toBe(11);
    expect(valueOf(draft, BD_KPI_IDS.leadToOpportunityConversion)).toBe(45.5); // 5 converted of 11
    expect(valueOf(draft, BD_KPI_IDS.activeOpportunities)).toBe(9); // 11 rows, 2 closed out
    expect(valueOf(draft, BD_KPI_IDS.pipelineValue)).toBe(4750000);
    expect(valueOf(draft, BD_KPI_IDS.opportunitiesStalled)).toBe(1); // below minimum contact
    expect(valueOf(draft, BD_KPI_IDS.awaitingFundingOverdue)).toBe(0); // 180-day limit
    expect(valueOf(draft, BD_KPI_IDS.proposalsSubmitted)).toBe(4); // the Drafted one is not sent
    expect(valueOf(draft, BD_KPI_IDS.proposalWinRate)).toBe(50); // 1 of 2 decided
    expect(valueOf(draft, BD_KPI_IDS.proposalConversionRate)).toBe(25); // 1 of 4 sent
    expect(valueOf(draft, BD_KPI_IDS.newBusinessWon)).toBe(950000); // the two awarded in October
  });

  it("flags the figures that will raise an Early Warning on submit", () => {
    const needsExplanation = bdKpisNeedingExplanation(compute(createDemoBdDraft()), BD_SUBMISSION_KPIS);
    const ids = needsExplanation.map((n) => n.kpiId);
    // 9 active projects sits between the amber 8 and the green 12.
    expect(ids).toContain(BD_KPI_IDS.activeOpportunities);
    expect(needsExplanation.find((n) => n.kpiId === BD_KPI_IDS.activeOpportunities)?.status).toBe("amber");
  });
});

describe("Business Development engine rules", () => {
  it("leaves a KPI uncalculated rather than reporting zero when a register is empty", () => {
    const computation = compute(blank());
    expect(computation.entries).toEqual([]);
    expect(computation.skipped).toHaveLength(BD_SUBMISSION_KPIS.length);
    expect(computation.skipped.every((s) => s.reason === "no_data")).toBe(true);
  });

  it("does not divide by zero when no proposal has been decided", () => {
    const report = blank();
    report.leads.leads = [
      { ...blankLead(), id: "p1", organisation: "Kgatelopele Co-op", status: "Proposal", proposalStage: "Under review", proposalValue: 100000 },
    ];
    const computation = compute(report);
    expect(computation.entries.find((e) => e.kpiId === BD_KPI_IDS.proposalsSubmitted)?.value).toBe(1);
    const skipped = computation.skipped.find((s) => s.kpiId === BD_KPI_IDS.proposalWinRate);
    expect(skipped?.detail).toMatch(/divide by zero/);
  });

  it("groups several projects under one client, whatever the capitals", () => {
    const project = { ...blankOpportunity(), client: "Thornhill Agri Services", stage: "Implementation" as const };
    const groups = groupProjectsByClient([
      { ...project, id: "a" },
      { ...project, id: "b", client: "thornhill agri services " },
      { ...project, id: "c", client: "Another" },
      { ...project, id: "d", client: "" },
    ]);
    expect(groups.map((g) => [g.client, g.projects.map((p) => p.id)])).toEqual([
      ["Another", ["c"]],
      ["Thornhill Agri Services", ["a", "b"]],
    ]);
  });

  it("counts projects awaiting funding beyond the configured limit", () => {
    const draft = createDemoBdDraft();
    const config: BdConfig = { ...DEFAULT_BD_CONFIG, awaitingFundingMaxDays: 60 };
    expect(compute(draft, config).entries.find((e) => e.kpiId === BD_KPI_IDS.awaitingFundingOverdue)?.value).toBe(1);
  });

  it("grades the awaiting-funding KPI with its proposed default thresholds", () => {
    const kpi = BD_SUBMISSION_KPIS.find((k) => k.id === BD_KPI_IDS.awaitingFundingOverdue)!;
    expect(kpi.greenThreshold).toBe(0);
    expect(kpi.amberThreshold).toBe(2);
    expect(kpi.lowerIsBetter).toBe(true);
    expect(kpi.thresholdApproval).toBe("proposed");
    expect(previewBdStatus(kpi, 0).status).toBe("green");
    expect(previewBdStatus(kpi, 1).status).toBe("amber");
    expect(previewBdStatus(kpi, 3).status).toBe("red");
  });

  it("raises the seeded warning with the agreed action for an overdue Awaiting funding project", () => {
    const config: BdConfig = { ...DEFAULT_BD_CONFIG, awaitingFundingMaxDays: 60 };
    const computation = compute(createDemoBdDraft(), config);
    const value = computation.entries.find((e) => e.kpiId === BD_KPI_IDS.awaitingFundingOverdue)!.value;
    expect(value).toBe(1); // Siyazisiza started 2026-07-15, 84 days before the test clock
    const kpi = { ...BD_SUBMISSION_KPIS.find((k) => k.id === BD_KPI_IDS.awaitingFundingOverdue)!, currentValue: value };
    expect(previewBdStatus(kpi, value).status).toBe("amber");

    const { risks } = reconcileRiskForKpi(kpi, "amber", DEMO_RISKS);
    const risk = risks.find((r) => r.kpiId === kpi.id);
    expect(risk?.status).toBe("Active");
    expect(risk?.recommendedAction).toBe("Consider moving this project back to Leads.");
  });

  it("computes expected reports from a project's frequency and span", () => {
    const project = {
      ...blankOpportunity(),
      dateCreated: "2026-01-01",
      reporting: { frequency: "Quarterly", dueDates: [], submissions: [] },
    };
    expect(expectedReports(project, new Date("2026-07-01"))).toBe(2);

    const monthly = { ...project, reporting: { frequency: "Monthly", dueDates: [], submissions: [] } };
    expect(expectedReports(monthly, new Date("2026-07-01"))).toBe(6);
  });

  it("counts projects below the configured minimum contact in the last 90 days", () => {
    const config: BdConfig = { ...DEFAULT_BD_CONFIG, minContactsPerQuarter: 4 };
    const report = blank();
    const base = {
      estimatedValue: 100000,
      stage: "Implementation" as const,
      owner: "Zamo Shongwe",
      dateCreated: "2026-06-01",
    };
    const contact = (date: string) => ({ date, channel: "Email" });
    report.opportunities.opportunities = [
      { ...base, id: "o1", opportunityName: "A", client: "A", contacts: [contact("2026-09-01")] },
      {
        ...base,
        id: "o2",
        opportunityName: "B",
        client: "B",
        contacts: [
          contact("2026-10-05"),
          contact("2026-10-04"),
          contact("2026-10-03"),
          contact("2026-10-02"),
        ],
      },
    ];
    expect(summariseOpportunities(report, config, TODAY)!.stalled).toBe(1);

    const lenient: BdConfig = { ...config, minContactsPerQuarter: 1 };
    expect(summariseOpportunities(report, lenient, TODAY)!.stalled).toBe(0);
  });

  it("skips a section marked Not Applicable instead of reporting it as nothing", () => {
    const report = createDemoBdDraft();
    report.leads.notApplicable = true;
    const computation = compute(report);
    const skippedIds = computation.skipped.map((s) => s.kpiId);
    expect(skippedIds).toContain(BD_KPI_IDS.newLeads);
    expect(skippedIds).toContain(BD_KPI_IDS.leadToOpportunityConversion);
    expect(skippedIds).not.toContain(BD_KPI_IDS.pipelineValue);
    expect(computation.skipped[0].detail).toMatch(/Not Applicable/);
  });

  it("reports an unapproved threshold as threshold_unset, never as a colour", () => {
    const kpi = BD_SUBMISSION_KPIS.find((k) => k.id === BD_KPI_IDS.proposalConversionRate)!;
    expect(previewBdStatus(kpi, 2).status).toBe("threshold_unset");
    const graded = BD_SUBMISSION_KPIS.find((k) => k.id === BD_KPI_IDS.pipelineValue)!;
    expect(previewBdStatus(graded, 3800000).status).toBe("green");
    expect(previewBdStatus(undefined, 1).status).toBe("no_data");
  });
});

describe("Business Development cross-register actions", () => {
  const TODAY_FIXED = new Date("2026-10-07T12:00:00");

  it("moves a converted lead into an Awaiting funding project with a link id", () => {
    const lead = createDemoBdDraft().leads.leads.find((l) => l.status === "Converted")!;
    const project = leadToProject(lead, TODAY_FIXED);
    expect(project.client).toBe(lead.organisation);
    expect(project.stage).toBe("Awaiting funding");
    expect(project.sourceLeadId).toBe(lead.id);
    expect(project.dateCreated).toBe("2026-10-07");
    expect(project.estimatedValue).toBe(lead.estimatedValue);
  });

  it("creates one project for a converted lead and never a second", () => {
    const report = blank();
    const lead = { ...blankLead(), id: "l1", organisation: "Green Farms", status: "Converted", owner: "Zamo Shongwe", estimatedValue: 5000, proposalValue: 9000 };
    report.leads.leads = [lead];
    const project = projectForConvertedLead(report, lead, TODAY_FIXED)!;

    expect(project).toMatchObject({ sourceLeadId: "l1", estimatedValue: 9000, awardDate: "2026-10-07" });
    report.opportunities.opportunities = [project];
    expect(projectForConvertedLead(report, lead, TODAY_FIXED)).toBeNull();
    expect(projectForConvertedLead(report, { ...lead, id: "l2", status: "Qualified" }, TODAY_FIXED)).toBeNull();
  });

  it("counts new business only from converted-lead projects awarded this period or later", () => {
    const report = blank();
    const project = (id: string, extra: object) => ({ ...blankOpportunity(), id, estimatedValue: 100, dateCreated: "2026-09-01", ...extra });
    report.opportunities.opportunities = [
      project("typed-in", { awardDate: "2026-10-02" }),
      project("earlier", { sourceLeadId: "a", awardDate: "2026-09-30" }),
      project("this-month", { sourceLeadId: "b", awardDate: "2026-10-01" }),
    ];
    expect(newBusinessProjects(report).map((p) => p.id)).toEqual(["this-month"]);
    expect(valueOf(report, BD_KPI_IDS.newBusinessWon)).toBe(100);
  });

  it("groups converted leads by the stage reached", () => {
    const draft = createDemoBdDraft();
    const leads = draft.leads.leads.map((lead, i) => ({
      ...lead,
      status: "Converted",
      nextAction: i === 0 ? "Meeting 2" : "Proposal",
    }));
    const groups = convertedByNextAction(leads);
    expect(groups["Meeting 2"]).toBe(1);
    expect(groups.Proposal).toBe(10);
    expect(generateBdSectionCommentary({ ...draft, leads: { ...draft.leads, leads } }, "leads")).toMatch(
      /converted by stage reached/
    );
  });

  it("reads old due dates and new report rows through one helper", () => {
    const old = reportRowsFor({
      frequency: "Quarterly",
      dueDates: ["2026-09-30", "2026-10-05"],
      submissions: [{ dueDate: "2026-09-30", submittedDate: "2026-09-28" }],
    });
    expect(old).toHaveLength(2);
    expect(old[0]).toMatchObject({ reportType: "Progress report", submittedDate: "2026-09-28" });

    const rows = [
      { id: "r1", reportType: "Financial report", dueDate: "2026-12-01", submittedDate: "2026-11-30" },
    ];
    expect(reportRowsFor({ frequency: "Monthly", dueDates: [], submissions: [], rows })).toEqual(rows);
  });

  it("builds a report register with on time, late, overdue and due rows", () => {
    const today = new Date("2026-10-07T12:00:00");
    const project = {
      ...blankOpportunity(),
      opportunityName: "Riverside project",
      client: "Riverside Co-op",
      reporting: {
        frequency: "Quarterly",
        dueDates: ["2026-09-30", "2026-10-02", "2026-10-06", "2026-11-30", ""],
        submissions: [
          { dueDate: "2026-09-30", submittedDate: "2026-09-28" },
          { dueDate: "2026-10-02", submittedDate: "2026-10-04" },
        ],
      },
    };
    const rows = projectReportRows([project], today);
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.status)).toEqual(["On time", "Late", "Overdue", "Due"]);
    expect(rows[0]).toMatchObject({ project: "Riverside project", client: "Riverside Co-op", frequency: "Quarterly" });
  });

  it("warns on Meeting 3 with New or Contacted, but never blocks submission", () => {
    const draft = createDemoBdDraft();
    const stuck = { ...draft.leads.leads[0], nextAction: "Meeting 3", status: "Contacted" };
    expect(leadAttention(stuck)).toBe("Third meeting reached and the lead has not progressed. Consider changing approach.");
    expect(leadAttention({ ...stuck, status: "Converted" })).toBeNull();

    draft.leads.leads[0] = stuck;
    expect(validateBdReport(draft, { config: DEFAULT_BD_CONFIG, today: TODAY }).valid).toBe(true);
  });

  it("summarises sources, next actions and leads needing a change of approach", () => {
    const draft = createDemoBdDraft();
    draft.leads.leads[0] = { ...draft.leads.leads[0], source: "Referral", nextAction: "Meeting 1" };
    draft.leads.leads[1] = { ...draft.leads.leads[1], nextAction: "Meeting 3", status: "Contacted" };
    const generated = generateBdSectionCommentary(draft, "leads", DEFAULT_BD_CONFIG, TODAY_FIXED);
    expect(generated).toMatch(/11 leads recorded/);
    expect(generated).toMatch(/\d from Referral/);
    expect(generated).toMatch(/1 x Meeting 1/);
    expect(generated).toMatch(/1 lead needs a change of approach/);
  });

  it("returns an over-funding project to Leads with the client and value carried over", () => {
    const draft = createDemoBdDraft();
    const project = draft.opportunities.opportunities.find((o) => o.stage === "Awaiting funding")!;
    const lead = projectToLead(project, DEFAULT_BD_CONFIG, TODAY_FIXED);
    expect(lead.organisation).toBe(project.client);
    expect(lead.estimatedValue).toBe(project.estimatedValue);
    expect(lead.source).toBe("Existing client");
    expect(lead.status).toBe(DEFAULT_BD_CONFIG.leadStatuses[0]);
    expect(lead.notes).toMatch(project.opportunityName);
  });

  it("generates commentary from rows but respects a manager's edit", () => {
    const draft = createDemoBdDraft();
    const generated = generateBdSectionCommentary(draft, "leads", DEFAULT_BD_CONFIG, TODAY_FIXED);
    expect(generated).toMatch(/11 leads recorded/);
    expect(generated).toMatch(/converted/);
    expect(generated).toMatch(/4 proposals sent/);

    const filled = withGeneratedCommentary(draft, DEFAULT_BD_CONFIG, TODAY_FIXED);
    expect(filled.leads.commentary).toBe(generated);
    expect(filled.leads.commentaryGenerated).toBe(true);

    const edited = { ...draft, leads: { ...draft.leads, commentary: "Manager's note", commentaryGenerated: false } };
    expect(withGeneratedCommentary(edited, DEFAULT_BD_CONFIG, TODAY_FIXED).leads.commentary).toBe("Manager's note");
  });

  it("counts overdue project reports and grades the KPI", () => {
    const project = {
      ...blankOpportunity(),
      reporting: {
        frequency: "Monthly",
        dueDates: ["2026-08-25", "2026-09-25", "2026-12-25"],
        submissions: [{ dueDate: "2026-08-25", submittedDate: "2026-08-24" }],
      },
    };
    expect(overdueReports(project, TODAY_FIXED)).toBe(1);

    const report = blank();
    report.opportunities.opportunities = [{ ...project, id: "p1" }];
    const value = compute(report).entries.find((e) => e.kpiId === BD_KPI_IDS.projectReportsOverdue)!.value;
    expect(value).toBe(1);
    const kpi = BD_SUBMISSION_KPIS.find((k) => k.id === BD_KPI_IDS.projectReportsOverdue)!;
    expect(previewBdStatus(kpi, 3).status).toBe("red");
    const { risks } = reconcileRiskForKpi({ ...kpi, currentValue: 3 }, "red", DEMO_RISKS);
    expect(risks.some((r) => r.kpiId === BD_KPI_IDS.projectReportsOverdue && r.level === "red")).toBe(true);
  });

  it("combines section commentaries under their names and tolerates empty sections", () => {
    const draft = withGeneratedCommentary(createDemoBdDraft(), DEFAULT_BD_CONFIG, TODAY_FIXED);
    const combined = combineBdCommentary(draft);
    expect(combined).toMatch(/^Leads:/);
    expect(combined).toMatch(/Active Projects:/);
    expect(combined).not.toMatch(/Proposals:|New Business:/);
  });
});

describe("Business Development validation", () => {
  it("refuses an empty submission", () => {
    const result = validateBdReport(blank(), { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.valid).toBe(false);
    expect(result.bySection.leads.state).toBe("incomplete");

    const undated = validateBdReport(
      { ...blank(), reportingPeriod: "", dueDate: "" },
      { config: DEFAULT_BD_CONFIG, today: TODAY }
    );
    expect(undated.issues.some((i) => i.section === "general")).toBe(true);
  });

  it("accepts an empty section only when it is marked Not Applicable", () => {
    const report = blank();
    for (const key of ["leads", "opportunities"] as const) {
      report[key].notApplicable = true;
    }
    report.reportingPeriod = "October 2026";
    report.dueDate = "2026-10-31";
    expect(validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY }).valid).toBe(true);
  });

  it("refuses a lead at Proposal until a stage is chosen, and Not set counts", () => {
    const report = createDemoBdDraft();
    const check = (proposalStage: string) => {
      report.leads.leads[0] = { ...report.leads.leads[0], status: "Proposal", proposalStage };
      return validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    };
    expect(check("").issues.map((i) => i.message)).toContain("Lead 1 - Proposal stage is required");
    expect(check("Not set").valid).toBe(true);
    expect(check("Maybe").issues.some((i) => i.message.includes("not an approved proposal stage"))).toBe(true);
  });

  it("ignores the deprecated probability field on older drafts", () => {
    const report = createDemoBdDraft();
    report.opportunities.opportunities[0] = { ...report.opportunities.opportunities[0], probability: 140 };
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.valid).toBe(true);
  });

  it("refuses an unapproved stage rather than silently dropping the record", () => {
    const report = createDemoBdDraft();
    report.opportunities.opportunities[0] = {
      ...report.opportunities.opportunities[0],
      stage: "Almost Closed" as never,
    };
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.issues.some((i) => i.message.includes("not an approved stage"))).toBe(true);
  });

  it("accepts a Lost proposal with no lost reason", () => {
    const report = createDemoBdDraft();
    report.leads.leads[0] = { ...report.leads.leads[0], status: "Proposal", proposalStage: "Lost", lostReason: "" };
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.valid).toBe(true);
  });

  it("refuses an unapproved lead next action", () => {
    const report = createDemoBdDraft();
    report.leads.leads[0] = { ...report.leads.leads[0], nextAction: "Send a carrier pigeon" };
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.issues.some((i) => /not an approved next action/i.test(i.message))).toBe(true);
  });

  it("refuses an unapproved reporting frequency", () => {
    const report = createDemoBdDraft();
    const project = report.opportunities.opportunities[0];
    report.opportunities.opportunities = report.opportunities.opportunities.map((o) =>
      o.id === project.id
        ? { ...o, reporting: { frequency: "Fortnightly", dueDates: [], submissions: [] } }
        : o
    );
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.issues.some((i) => /not an approved report frequency/i.test(i.message))).toBe(true);
  });

  it("refuses a contact logged on an unapproved channel", () => {
    const report = createDemoBdDraft();
    const project = report.opportunities.opportunities[0];
    report.opportunities.opportunities = report.opportunities.opportunities.map((o) =>
      o.id === project.id ? { ...o, contacts: [{ date: "2026-10-01", channel: "Carrier pigeon" }] } : o
    );
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.issues.some((i) => /not an approved contact channel/i.test(i.message))).toBe(true);
  });

  it("refuses a negative value in the in-session value history", () => {
    const report = createDemoBdDraft();
    const project = report.opportunities.opportunities[0];
    report.opportunities.opportunities = report.opportunities.opportunities.map((o) =>
      o.id === project.id
        ? { ...o, valueHistory: [{ date: "2026-09-01", value: -100, changedBy: "Zamo Shongwe" }] }
        : o
    );
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.issues.some((i) => /Value history/i.test(i.field))).toBe(true);
  });

  it("refuses a project closed out before it started", () => {
    const report = createDemoBdDraft();
    const project = report.opportunities.opportunities[0];
    report.opportunities.opportunities = report.opportunities.opportunities.map((o) =>
      o.id === project.id ? { ...o, closeOutDate: "2026-01-01" } : o
    );
    const result = validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY });
    expect(result.issues.some((i) => i.message.includes("Close-out date is before the start date"))).toBe(true);
  });
});

describe("percent complete", () => {
  it("snaps to the four stage points and names the stage", () => {
    expect([0, 37, 38, 62, 63, 90, 100].map(snapPercent)).toEqual([25, 25, 50, 50, 75, 100, 100]);
    expect(stageForPercent(75)).toBe("Maintenance");
    expect(projectPercent({ stage: "Implementation" })).toBe(50);
  });

  it("refuses a figure out of range or out of step with the stage", () => {
    const report = createDemoBdDraft();
    const check = (percentComplete: number) => {
      report.opportunities.opportunities[0] = { ...report.opportunities.opportunities[0], stage: "Implementation", percentComplete };
      return validateBdReport(report, { config: DEFAULT_BD_CONFIG, today: TODAY }).issues.map((i) => i.message);
    };
    expect(check(50)).toEqual([]);
    expect(check(75).join()).toMatch(/does not match the stage Implementation/);
    expect(check(120).join()).toMatch(/between 0 and 100/);
  });
});

describe("reports due", () => {
  const today = new Date("2026-10-07T12:00:00");
  const project = {
    ...blankOpportunity(),
    id: "p",
    opportunityName: "Riverside",
    reporting: { frequency: "Monthly", dueDates: ["2026-11-30", "2026-09-30", "2026-10-15", "2026-08-31"], submissions: [{ dueDate: "2026-08-31", submittedDate: "2026-08-30" }] },
  };

  it("lists only unsubmitted reports, soonest first, with their state", () => {
    expect(dueReports([project], today).map((r) => [r.dueDate, r.state])).toEqual([
      ["2026-09-30", "Overdue"],
      ["2026-10-15", "Due soon"],
      ["2026-11-30", "Upcoming"],
    ]);
  });

  it("marks one report submitted and the overdue count follows", () => {
    const [first] = dueReports([project], today);
    const reporting = withSubmission(project.reporting, first.rowId, "2026-10-07");
    const updated = { ...project, reporting };

    expect(overdueReports(project, today)).toBe(1);
    expect(overdueReports(updated, today)).toBe(0);
    expect(dueReports([updated], today)).toHaveLength(2);
    expect(reporting.submissions).toContainEqual({ dueDate: "2026-09-30", submittedDate: "2026-10-07" });
  });
});
