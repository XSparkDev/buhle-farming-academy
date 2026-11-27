// Business Development types - MVP proposed KPIs

import type { ReportingFrequency } from "./index";

export const BUSINESS_DEVELOPMENT_DEPARTMENT = "Business Development" as const;

export const BD_SECTION_KEYS = ["leads", "opportunities", "proposals", "newBusiness"] as const;

export type BdSectionKey = (typeof BD_SECTION_KEYS)[number];

export const BD_SECTION_LABELS: Record<BdSectionKey, string> = {
  leads: "Leads",
  opportunities: "Active Projects",
  proposals: "Proposals",
  newBusiness: "New Business",
};

/** One-line explanation shown on each section, so a manager knows what the
 *  register is for before opening it. */
export const BD_SECTION_PURPOSE: Record<BdSectionKey, string> = {
  leads: "Who asked about Buhle this period, where they came from, and what happened next.",
  opportunities:
    "Live projects, their value and how long since anyone touched them. One row per project; a client can have several projects.",
  proposals: "Proposals actually sent, and which of the decided ones were won.",
  newBusiness: "Contracts won, what they are worth, and when they started.",
};

export type BdSectionState = "complete" | "incomplete" | "attention" | "not_available" | "not_applicable";

export type BdReportStatus = "Not Submitted" | "Draft" | "Submitted";

export type BdSourceKind = "Manual Entry" | "Not Submitted";

export interface BdDataSource {
  kind: BdSourceKind;
  enteredBy?: string;
  enteredAt?: string;
}

export interface BdSectionEnvelope {
  commentary: string;
  notApplicable: boolean;
  /** True while the text is an auto-generated summary, not a person's edit. */
  commentaryGenerated?: boolean;
}

export type OpportunityStage = "Awaiting funding" | "Implementation" | "Maintenance" | "Project close-out";

export type ProposalStatus = "Draft" | "Submitted" | "Under Review" | "Negotiation" | "Won" | "Lost" | "Withdrawn";

export type LeadSource = "Website" | "Referral" | "Partnership" | "Existing client" | "Tender" | "Direct enquiry" | "Event" | "Other";

export type PartnershipStatus = "Identified" | "Contacted" | "Discussion" | "Proposal" | "Active" | "Closed" | "Not Proceeding";

export interface Lead {
  id: string;
  /** ISO timestamps. Set automatically on creation; never edited by hand. */
  createdAt?: string;
  updatedAt?: string;
  dateReceived: string;
  organisation: string;
  contact: string;
  source: LeadSource;
  estimatedValue?: number | null;
  owner: string;
  status: string;
  /** Status changes made in this demo session, newest last. */
  statusChanges?: { from: string; to: string; at: string; by: string }[];
  nextAction?: string;
  nextActionDate?: string;
  /** Optional note, used when a project is returned to Leads. */
  notes?: string;
}

export interface ProjectReportRowData {
  id: string;
  createdAt?: string;
  reportType: string;
  dueDate: string;
  submittedDate?: string;
  onTime?: boolean;
}

export interface Opportunity {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  opportunityName: string;
  client: string;
  contact?: string;
  dateCreated: string;
  source?: LeadSource;
  opportunityType?: string;
  estimatedValue: number | null;
  /** Value changes made in this demo session, with the person who made them. */
  valueHistory?: { date: string; value: number; changedBy: string }[];
  /** @deprecated Kept so older demo drafts still load. No longer edited or derived. */
  probability?: number | null;
  /** @deprecated Kept so older demo drafts still load. No longer edited or derived. */
  weightedValue?: number | null;
  stage: OpportunityStage;
  /** Where the project itself stands, separate from the funding Stage: a
   *  funded project can still be Parked, and a Cancelled one keeps the stage
   *  it reached. Optional so drafts saved before this field still load; new
   *  rows default to "Parked". No KPI reads it. */
  projectStatus?: string;
  /** Stage changes made in this demo session, newest last. */
  statusChanges?: { from: string; to: string; at: string; by: string }[];
  /** Project status changes made in this demo session, newest last. */
  projectStatusChanges?: { from: string; to: string; at: string; by: string }[];
  expectedCloseDate?: string;
  owner: string;
  status?: string;
  /** Set when this project was moved from a Converted lead. */
  sourceLeadId?: string;
  /** Set when this project was carried forward from a won proposal. */
  proposalId?: string;
  /** Reporting schedule for this project. Old drafts keep dueDates/submissions;
   *  new drafts use one report row per report, including its type and state. */
  reporting?: {
    frequency: string;
    dueDates: string[];
    submissions: { dueDate: string; submittedDate?: string; onTime?: boolean }[];
    rows?: ProjectReportRowData[];
    firstDueDate?: string;
    endDate?: string;
  };
  /** Contact log for this project, used to measure whether it is being worked. */
  contacts?: { date: string; channel: string; note?: string; createdAt?: string }[];
  nextAction?: string;
  nextActionDate?: string;
  notes?: string;
  /** Optional close-out date for a project that has reached its end. */
  closeOutDate?: string;
}

export interface Proposal {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  client: string;
  opportunityId?: string;
  dateSubmitted: string;
  proposalValue: number | null;
  expectedDecisionDate?: string;
  owner: string;
  status: ProposalStatus;
  /** Status changes made in this demo session, newest last. */
  statusChanges?: { from: string; to: string; at: string; by: string }[];
  won: boolean | null;
  /** What the client actually awarded, used when carrying a win forward. */
  whatWasWon?: string;
  lostReason?: string;
  notes?: string;
}

export interface NewBusiness {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  client: string;
  opportunityId?: string;
  /** Set when this win was carried forward from a won proposal. */
  proposalId?: string;
  businessService?: string;
  awardDate: string;
  contractStartDate?: string;
  wonValue: number | null;
  owner: string;
  businessCategory?: string;
  notes?: string;
}

export interface BdLeadsData extends BdSectionEnvelope {
  leads: Lead[];
}

export interface BdOpportunitiesData extends BdSectionEnvelope {
  opportunities: Opportunity[];
}

export interface BdProposalsData extends BdSectionEnvelope {
  proposals: Proposal[];
}

export interface BdNewBusinessData extends BdSectionEnvelope {
  newBusiness: NewBusiness[];
}

export interface BdReport {
  reportId: string;
  /** The reporting cycle this report answers. One report per cycle, matched by
   *  this id the same way every other department's reports are matched. */
  cycleId: string;
  department: typeof BUSINESS_DEVELOPMENT_DEPARTMENT;
  reportingPeriod: string;
  dueDate: string;
  status: BdReportStatus;
  savedAt?: string;
  submittedAt?: string;
  submittedBy?: string;
  dataSource?: BdDataSource;
  leads: BdLeadsData;
  opportunities: BdOpportunitiesData;
  proposals: BdProposalsData;
  newBusiness: BdNewBusinessData;
  sectionStates?: Record<BdSectionKey, BdSectionState>;
}

export const BD_KPI_IDS = {
  activeOpportunities: "bd-active-opportunities",
  pipelineValue: "bd-pipeline-value",
  newLeads: "bd-new-leads",
  proposalsSubmitted: "bd-proposals-submitted",
  proposalWinRate: "bd-proposal-win-rate",
  newBusinessWon: "bd-new-business-won",
  newBusinessWonCount: "bd-new-business-won-count",
  opportunitiesStalled: "bd-opportunities-stalled",
  awaitingFundingOverdue: "bd-awaiting-funding-overdue",
  projectReportsOverdue: "bd-project-reports-overdue",
  proposalConversionRate: "bd-proposal-conversion",
  leadToOpportunityConversion: "bd-lead-to-opportunity",
} as const;

export interface BdConfig {
  leadSources: readonly LeadSource[] | string[];
  /** What may be recorded as a lead's status. Kept in configuration rather
   *  than in the validation code, because "what counts as converted" is a
   *  policy question that belongs in Administration. */
  leadStatuses: string[];
  opportunityStages: readonly OpportunityStage[] | string[];
  /** Where a project stands in its own right, shown as a badge on the record
   *  and kept apart from the funding stage. Editable in Administration. */
  projectStatuses: string[];
  proposalStatuses: readonly ProposalStatus[] | string[];
  partnershipStatuses: readonly PartnershipStatus[] | string[];
  opportunityTypes: string[];
  businessCategories: string[];
  reportingFrequency: ReportingFrequency;
  /** Fixed choices for the Next action dropdown on a converted lead. */
  nextActions: string[];
  /** Channels a project contact can be logged against. */
  contactChannels: string[];
  /** Reporting cadences available on a project's reporting schedule. */
  reportFrequencies: string[];
  /** Types of report that can be scheduled for a project. */
  reportTypes: string[];
  /** Minimum contacts in the last 90 days before a project counts as below contact. */
  minContactsPerQuarter: number;
  /** Days in Awaiting funding before a project raises an Early Warning. */
  awaitingFundingMaxDays: number;
}
