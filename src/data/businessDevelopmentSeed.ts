// ============================================================================
// DEMO / SAMPLE DATA - NOT REAL BUHLE BUSINESS DEVELOPMENT PERFORMANCE.
// Business Development vocabularies, blank record factories, the KPI
// templates their registers feed, and a demo draft submission so the BD
// dashboard has something to show before live data is connected.
// ============================================================================
import type { Kpi } from "../types";
import {
  BD_KPI_IDS,
  BUSINESS_DEVELOPMENT_DEPARTMENT,
  type BdConfig,
  type BdReport,
  type Lead,
  type LeadSource,
  type NewBusiness,
  type Opportunity,
  type OpportunityStage,
  type PartnershipStatus,
  type Proposal,
  type ProposalStatus,
} from "../types/businessDevelopment";

export const DEFAULT_LEAD_SOURCES = [
  "Website",
  "Referral",
  "Partnership",
  "Existing client",
  "Tender",
  "Direct enquiry",
  "Event",
  "Other",
] as const satisfies readonly LeadSource[];

/**
 * What may be recorded as a lead's status. "Converted" is the vocabulary the
 * lead-to-opportunity rate is built from, so it is named here rather than
 * assumed by the engine: a department that calls it "Won" changes it here.
 */
export const DEFAULT_LEAD_STATUSES = ["New", "Contacted", "Qualified", "Converted", "Closed - Lost"] as const;

export const DEFAULT_OPPORTUNITY_STAGES = [
  "Awaiting funding",
  "Implementation",
  "Maintenance",
  "Project close-out",
] as const satisfies readonly OpportunityStage[];

export const DEFAULT_PROPOSAL_STATUSES = [
  "Draft",
  "Submitted",
  "Under Review",
  "Negotiation",
  "Won",
  "Lost",
  "Withdrawn",
] as const satisfies readonly ProposalStatus[];

export const DEFAULT_PARTNERSHIP_STATUSES = [
  "Identified",
  "Contacted",
  "Discussion",
  "Proposal",
  "Active",
  "Closed",
  "Not Proceeding",
] as const satisfies readonly PartnershipStatus[];

/**
 * Where a project stands in its own right. Deliberately separate from the
 * funding stage: a project can be fully funded (Implementation) and still be
 * On hold, and a Cancelled project keeps whichever stage it reached. New rows
 * start Parked because a project that has just arrived from a lead or a won
 * proposal has not actually started yet.
 */
export const DEFAULT_PROJECT_STATUSES = ["Parked", "Active", "On hold", "Completed", "Cancelled"] as const;

export const DEFAULT_OPPORTUNITY_TYPES = ["New business", "Upsell", "Renewal", "Partnership"] as const;

export const DEFAULT_BUSINESS_CATEGORIES = ["Agriculture", "Training", "Consultancy", "Other"] as const;

export const DEFAULT_NEXT_ACTIONS = ["Meeting 1", "Meeting 2", "Meeting 3", "Proposal"] as const;

export const DEFAULT_CONTACT_CHANNELS = ["Email", "Phone call", "WhatsApp", "Meeting", "Teams / chat", "Other"] as const;

export const DEFAULT_REPORT_FREQUENCIES = ["Monthly", "Quarterly", "Six-monthly", "Annually"] as const;

export const DEFAULT_REPORT_TYPES = [
  "Progress report",
  "Financial report",
  "Narrative report",
  "Close-out report",
] as const;

export const DEFAULT_MIN_CONTACTS_PER_QUARTER = 4;

export const DEFAULT_AWAITING_FUNDING_MAX_DAYS = 180;

export const DEFAULT_BD_CONFIG: BdConfig = {
  leadSources: [...DEFAULT_LEAD_SOURCES],
  leadStatuses: [...DEFAULT_LEAD_STATUSES],
  opportunityStages: [...DEFAULT_OPPORTUNITY_STAGES],
  projectStatuses: [...DEFAULT_PROJECT_STATUSES],
  proposalStatuses: [...DEFAULT_PROPOSAL_STATUSES],
  partnershipStatuses: [...DEFAULT_PARTNERSHIP_STATUSES],
  opportunityTypes: [...DEFAULT_OPPORTUNITY_TYPES],
  businessCategories: [...DEFAULT_BUSINESS_CATEGORIES],
  // Monthly: BD reviews its pipeline every month, and a quarter of pipeline
  // movement is three months of stall the dashboard never sees.
  reportingFrequency: "Monthly",
  nextActions: [...DEFAULT_NEXT_ACTIONS],
  contactChannels: [...DEFAULT_CONTACT_CHANNELS],
  reportFrequencies: [...DEFAULT_REPORT_FREQUENCIES],
  reportTypes: [...DEFAULT_REPORT_TYPES],
  minContactsPerQuarter: DEFAULT_MIN_CONTACTS_PER_QUARTER,
  awaitingFundingMaxDays: DEFAULT_AWAITING_FUNDING_MAX_DAYS,
};

// ---------------------------------------------------------------------------
// Blank record factories
// ---------------------------------------------------------------------------

const rid = (prefix: string) => `bd-${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const blankLead = (): Lead => ({
  id: rid("lead"),
  createdAt: new Date().toISOString(),
  updatedAt: undefined,
  dateReceived: "",
  organisation: "",
  contact: "",
  source: "Direct enquiry",
  estimatedValue: null,
  owner: "",
  status: "New",
  statusChanges: [],
  nextAction: "",
  nextActionDate: "",
  notes: "",
});

export const blankOpportunity = (): Opportunity => ({
  id: rid("opp"),
  createdAt: new Date().toISOString(),
  opportunityName: "",
  client: "",
  contact: "",
  dateCreated: "",
  source: "Direct enquiry",
  opportunityType: "New business",
  estimatedValue: null,
  valueHistory: [],
  stage: "Awaiting funding",
  projectStatus: "Parked",
  statusChanges: [],
  projectStatusChanges: [],
  reporting: { frequency: "Monthly", dueDates: [], submissions: [] },
  expectedCloseDate: "",
  owner: "",
  contacts: [],
  nextAction: "",
  nextActionDate: "",
  notes: "",
  closeOutDate: "",
});

export const blankProposal = (): Proposal => ({
  id: rid("prop"),
  createdAt: new Date().toISOString(),
  client: "",
  opportunityId: "",
  dateSubmitted: "",
  proposalValue: null,
  expectedDecisionDate: "",
  owner: "",
  status: "Draft",
  statusChanges: [],
  won: null,
  whatWasWon: "",
  notes: "",
});

export const blankNewBusiness = (): NewBusiness => ({
  id: rid("win"),
  createdAt: new Date().toISOString(),
  client: "",
  opportunityId: "",
  businessService: "",
  awardDate: "",
  contractStartDate: "",
  wonValue: null,
  owner: "",
  businessCategory: "Agriculture",
  notes: "",
});

/** A new, empty submission. Registers start empty rather than with a blank
 *  row, so a draft cannot "report" a record that says nothing. */
export function createBlankBdReport(params: {
  cycleId: string;
  reportingPeriod: string;
  dueDate: string;
}): BdReport {
  const envelope = () => ({ commentary: "", notApplicable: false, commentaryGenerated: false });
  return {
    reportId: `bd-report-${params.cycleId}`,
    cycleId: params.cycleId,
    department: BUSINESS_DEVELOPMENT_DEPARTMENT,
    reportingPeriod: params.reportingPeriod,
    dueDate: params.dueDate,
    status: "Not Submitted",
    leads: { ...envelope(), leads: [] },
    opportunities: { ...envelope(), opportunities: [] },
    proposals: { ...envelope(), proposals: [] },
    newBusiness: { ...envelope(), newBusiness: [] },
    dataSource: { kind: "Not Submitted" },
  };
}

// ---------------------------------------------------------------------------
// KPIs
// ---------------------------------------------------------------------------

const PERIODS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep"];
const hist = (values: number[]) => values.map((value, i) => ({ period: PERIODS[i], value }));

const base = {
  department: BUSINESS_DEVELOPMENT_DEPARTMENT,
  measurementFrequency: "monthly" as const,
  owner: "Business Development Manager",
  lastUpdated: "2026-10-05",
  thresholdApproval: "proposed" as const,
  dataAvailable: true,
};

/**
 * Business Development KPIs, seeded with demo figures for the last submitted
 * month so the dashboard has a position to show. Every figure is recalculated
 * from the four registers the moment a BD submission lands.
 *
 * Thresholds are PROPOSED starting points, not Board-approved. The conversion
 * figures ship with no threshold at all and report "threshold not set" rather
 * than an invented verdict: nobody has approved a target for Buhle yet, and
 * inventing one would manufacture a colour.
 */
export const BD_SUBMISSION_KPIS: Kpi[] = [
  {
    ...base,
    id: BD_KPI_IDS.activeOpportunities,
    name: "Active Projects",
    unit: "count",
    currentValue: 7,
    previousValue: 6,
    target: 15,
    greenThreshold: 12,
    amberThreshold: 8,
    history: hist([4, 5, 5, 6, 6, 7]),
    insight:
      "Projects that have not reached Project close-out. Derived from the project register, so a project nobody has closed is still counted.",
    sourceSystem: "BD submission - Active Project register",
  },
  {
    ...base,
    id: BD_KPI_IDS.pipelineValue,
    name: "Active Project Value",
    unit: "currency",
    currentValue: 3800000,
    previousValue: 3150000,
    target: 3000000,
    greenThreshold: 2400000,
    amberThreshold: 1800000,
    history: hist([2100000, 2450000, 2600000, 2900000, 3150000, 3800000]),
    insight:
      "Sum of the project value of every project not yet at Project close-out. It says what the active portfolio is worth if everything in it proceeds.",
    sourceSystem: "BD submission - Active Project register",
  },
  {
    ...base,
    id: BD_KPI_IDS.newLeads,
    name: "New Leads / Enquiries",
    unit: "count",
    currentValue: 6,
    previousValue: 5,
    target: 8,
    greenThreshold: 6,
    amberThreshold: 4,
    history: hist([3, 4, 4, 5, 5, 6]),
    insight: "Enquiries recorded in the period, whatever happened to them afterwards.",
    sourceSystem: "BD submission - lead register",
  },
  {
    ...base,
    id: BD_KPI_IDS.proposalsSubmitted,
    name: "Proposals Submitted",
    unit: "count",
    currentValue: 5,
    previousValue: 4,
    target: 6,
    greenThreshold: 4,
    amberThreshold: 2,
    history: hist([2, 3, 3, 4, 4, 5]),
    insight: "Proposals sent in the period, including those still under review.",
    sourceSystem: "BD submission - proposal register",
  },
  {
    ...base,
    id: BD_KPI_IDS.proposalWinRate,
    name: "Proposal Win Rate",
    unit: "percent",
    currentValue: 50,
    previousValue: 42.9,
    target: 35,
    greenThreshold: 35,
    amberThreshold: 25,
    history: hist([33.3, 40, 37.5, 42.9, 42.9, 50]),
    insight:
      "Proposals won out of proposals that have been decided. Drafts and those under review are excluded, because counting them would punish a proposal for not being answered yet.",
    sourceSystem: "BD submission - proposal register",
  },
  {
    ...base,
    id: BD_KPI_IDS.proposalConversionRate,
    name: "Proposal Conversion Rate",
    unit: "percent",
    currentValue: 20,
    previousValue: 18.2,
    target: 0,
    greenThreshold: null,
    amberThreshold: null,
    history: hist([14.3, 16.7, 15.8, 18.2, 18.2, 20]),
    insight:
      "Proposals won out of ALL proposals sent, decided or not. The stricter companion to the win rate. No approved target yet.",
    sourceSystem: "BD submission - proposal register",
  },
  {
    ...base,
    id: BD_KPI_IDS.leadToOpportunityConversion,
    name: "Lead Conversion",
    unit: "percent",
    currentValue: 33.3,
    previousValue: 28.6,
    target: 0,
    greenThreshold: null,
    amberThreshold: null,
    history: hist([22.2, 25, 26.3, 28.6, 28.6, 33.3]),
    insight:
      "Leads recorded as Converted out of all leads received. Only meaningful once the lead register records an outcome for each enquiry. No approved target yet.",
    sourceSystem: "BD submission - lead register",
  },
  {
    ...base,
    id: BD_KPI_IDS.newBusinessWon,
    name: "New Business Won",
    unit: "currency",
    currentValue: 950000,
    previousValue: 415000,
    target: 1000000,
    greenThreshold: 800000,
    amberThreshold: 500000,
    history: hist([180000, 240000, 310000, 265000, 415000, 950000]),
    insight: "Contracted value of the new business won in the period, from the new business register.",
    sourceSystem: "BD submission - new business register",
  },
  {
    ...base,
    id: BD_KPI_IDS.newBusinessWonCount,
    name: "New Contracts Won",
    unit: "count",
    currentValue: 2,
    previousValue: 1,
    target: 0,
    greenThreshold: null,
    amberThreshold: null,
    history: hist([1, 1, 1, 1, 1, 2]),
    insight: "Number of separate contracts won. Counted apart from their value: one large contract is not three wins.",
    sourceSystem: "BD submission - new business register",
  },
  {
    ...base,
    id: BD_KPI_IDS.awaitingFundingOverdue,
    name: "Projects awaiting funding too long",
    unit: "count",
    currentValue: 1,
    previousValue: 0,
    target: 0,
    // Proposed default thresholds, pending approval. Lower is better: 0 is
    // green, 1-2 amber, 3 or more red. Marked "proposed" by the shared base.
    greenThreshold: 0,
    amberThreshold: 2,
    lowerIsBetter: true,
    history: hist([0, 0, 1, 1, 0, 1]),
    insight:
      "Active projects still in Awaiting funding beyond the configured limit. Consider moving this project back to Leads. Proposed default thresholds: 0 green, 1-2 amber, 3 or more red - pending approval.",
    sourceSystem: "BD submission - active project register",
  },
  {
    ...base,
    id: BD_KPI_IDS.projectReportsOverdue,
    name: "Project Reports Overdue",
    unit: "count",
    currentValue: 0,
    previousValue: 0,
    target: 0,
    greenThreshold: 0,
    amberThreshold: 2,
    lowerIsBetter: true,
    history: hist([0, 0, 0, 1, 0, 0]),
    insight:
      "Due project reports with no actual submission date. Proposed default thresholds: 0 green, 1-2 amber, 3 or more red - pending approval.",
    sourceSystem: "BD submission - project reporting schedules",
  },
  {
    ...base,
    id: BD_KPI_IDS.opportunitiesStalled,
    name: "Projects Below Minimum Contact",
    unit: "count",
    currentValue: 1,
    previousValue: 2,
    target: 0,
    greenThreshold: 0,
    amberThreshold: 2,
    lowerIsBetter: true,
    history: hist([4, 3, 3, 2, 2, 1]),
    insight:
      "Active projects with fewer than the configured minimum contacts in the last 90 days. Lower is better: a project nobody has contacted is a project nobody is working.",
    sourceSystem: "BD submission - Active Project register",
  },
];

// ---------------------------------------------------------------------------
// Demo draft submission for the open BD cycle
// ---------------------------------------------------------------------------

export const BD_DEMO_CYCLE_ID = "cyc-bd-2026-10";

let seq = 0;
const did = (prefix: string) => `bd-demo-${prefix}-${++seq}`;

const lead = (
  dateReceived: string,
  organisation: string,
  contact: string,
  source: LeadSource,
  status: string,
  estimatedValue: number | null,
  owner = "Zamo Shongwe"
): Lead => ({
  id: did("lead"),
  createdAt: `${dateReceived}T08:00:00.000Z`,
  dateReceived,
  organisation,
  contact,
  source,
  estimatedValue,
  owner,
  status,
  statusChanges: [],
  nextAction: "",
  nextActionDate: "",
  notes: "",
});

const opportunity = (
  opportunityName: string,
  client: string,
  dateCreated: string,
  estimatedValue: number,
  _probability: number,
  stage: OpportunityStage,
  latestContactDate: string,
  extra: Partial<Opportunity> = {}
): Opportunity => ({
  id: did("opp"),
  createdAt: `${dateCreated}T08:00:00.000Z`,
  opportunityName,
  client,
  dateCreated,
  estimatedValue,
  valueHistory: [{ date: dateCreated, value: estimatedValue, changedBy: "Zamo Shongwe" }],
  statusChanges: [],
  stage,
  // Demo rows get a project status that matches the stage they are in, so the
  // badge reads sensibly on first load. A real row is typed by the owner.
  projectStatus: stage === "Project close-out" ? "Completed" : stage === "Awaiting funding" ? "Parked" : "Active",
  projectStatusChanges: [],
  contacts: [1, 2, 3, 4].map((n) => ({
    date: latestContactDate,
    createdAt: `${latestContactDate}T08:00:00.000Z`,
    channel: n === 1 ? "Meeting" : n === 2 ? "Email" : n === 3 ? "Phone call" : "WhatsApp",
    note: "Recorded in the demo project register.",
  })),
  owner: "Zamo Shongwe",
  opportunityType: "New business",
  source: "Referral",
  expectedCloseDate: "",
  nextAction: "",
  nextActionDate: "",
  notes: "",
  ...extra,
});

const proposal = (
  client: string,
  dateSubmitted: string,
  proposalValue: number,
  status: ProposalStatus,
  extra: Partial<Proposal> = {}
): Proposal => ({
  id: did("prop"),
  createdAt: `${dateSubmitted}T08:00:00.000Z`,
  client,
  dateSubmitted,
  proposalValue,
  owner: "Zamo Shongwe",
  status,
  statusChanges: [],
  won: status === "Won" ? true : status === "Lost" ? false : null,
  whatWasWon: status === "Won" ? "Contract awarded" : "",
  notes: "",
  ...extra,
});

const win = (client: string, businessService: string, awardDate: string, wonValue: number, category: string): NewBusiness => ({
  id: did("win"),
  createdAt: `${awardDate}T08:00:00.000Z`,
  client,
  businessService,
  awardDate,
  contractStartDate: awardDate,
  wonValue,
  owner: "Zamo Shongwe",
  businessCategory: category,
  notes: "",
});

/**
 * A draft for October 2026, pre-filled with sample rows so the BD submission
 * opens with realistic data. It is a DRAFT: none of these rows count towards
 * the KPIs until Zamo reviews and submits it.
 */
export function createDemoBdDraft(): BdReport {
  const report = createBlankBdReport({
    cycleId: BD_DEMO_CYCLE_ID,
    reportingPeriod: "October 2026",
    dueDate: "2026-10-31",
  });

  return {
    ...report,
    status: "Draft",
    savedAt: "2026-10-06T08:15:00.000Z",
    leads: {
      ...report.leads,
      leads: [
        lead("2026-09-28", "Kgatelopele Co-op", "P. Marumo", "Referral", "Qualified", 250000),
        lead("2026-09-30", "Mahlathi Trading", "S. Mahlathi", "Website", "Converted", 320000),
        lead("2026-10-01", "Waterfall Estate", "A. Naidoo", "Direct enquiry", "Contacted", 180000),
        lead("2026-10-02", "Mvezo Ventures", "T. Mpondo", "Event", "Converted", 260000),
        lead("2026-10-04", "KwaZulu Dairy", "N. Zulu", "Partnership", "Qualified", 540000),
        lead("2026-10-06", "Siyazisiza Co-operative", "B. Ndlovu", "Tender", "New", 450000),
      ],
    },
    opportunities: {
      ...report.opportunities,
      opportunities: [
        opportunity("Thornhill training contract", "Thornhill Agri Services", "2026-08-12", 850000, 60, "Implementation", "2026-10-01", {
          reporting: {
            frequency: "Quarterly",
            dueDates: ["2026-09-30", "2026-10-05"],
            submissions: [{ dueDate: "2026-09-30", submittedDate: "2026-09-28", onTime: true }],
            rows: [
              { id: "report-demo-1", createdAt: "2026-07-01T08:00:00.000Z", reportType: "Progress report", dueDate: "2026-09-30", submittedDate: "2026-09-28" },
              { id: "report-demo-2", createdAt: "2026-07-01T08:00:00.000Z", reportType: "Progress report", dueDate: "2026-10-05" },
            ],
          },
        }),
        opportunity("AgriSETA learner placement", "AgriSETA", "2026-09-05", 1200000, 40, "Implementation", "2026-09-28"),
        opportunity("Mahlathi poultry unit", "Mahlathi Trading", "2026-09-20", 320000, 25, "Awaiting funding", "2026-10-03"),
        opportunity("Waterfall irrigation audit", "Waterfall Estate", "2026-10-01", 180000, 15, "Implementation", "2026-10-05"),
        opportunity("Siyazisiza enterprise support", "Siyazisiza Co-operative", "2026-07-15", 450000, 50, "Awaiting funding", "2026-08-20", {
          contacts: [{ date: "2026-08-20", createdAt: "2026-08-20T08:00:00.000Z", channel: "Email", note: "Only one contact logged this quarter." }],
          nextAction: "Chase the co-operative's board resolution - no contact since August.",
          nextActionDate: "2026-10-10",
        }),
        opportunity("Mvezo vegetable supply", "Mvezo Ventures", "2026-09-12", 260000, 35, "Implementation", "2026-10-02"),
        opportunity("KwaZulu dairy skills programme", "KwaZulu Dairy", "2026-09-25", 540000, 30, "Awaiting funding", "2026-10-04"),
        opportunity("Nkosi kraal restock project", "Nkosi Livestock", "2026-06-10", 640000, 100, "Project close-out", "2026-09-15", {
          closeOutDate: "2026-09-15",
        }),
        opportunity("Drakensberg eco-tourism pilot", "Drakensberg Trails", "2026-05-20", 220000, 0, "Project close-out", "2026-08-30", {
          closeOutDate: "2026-08-30",
        }),
      ],
    },
    proposals: {
      ...report.proposals,
      proposals: [
        proposal("Thornhill Agri Services", "2026-09-18", 850000, "Won"),
        proposal("AgriSETA", "2026-09-30", 1200000, "Under Review"),
        proposal("Mvezo Ventures", "2026-10-02", 260000, "Submitted"),
        proposal("Drakensberg Trails", "2026-07-22", 220000, "Lost"),
        proposal("Waterfall Estate", "2026-10-05", 180000, "Draft"),
      ],
    },
    newBusiness: {
      ...report.newBusiness,
      newBusiness: [
        win("Nkosi Livestock", "Kraal restock and handling training", "2026-09-15", 640000, "Agriculture"),
        win("AgriSETA", "Short-course delivery partnership", "2026-10-03", 310000, "Training"),
      ],
    },
    dataSource: { kind: "Manual Entry", enteredBy: "Zamo Shongwe", enteredAt: "2026-10-06T08:15:00.000Z" },
  };
}
