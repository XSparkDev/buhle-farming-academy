// Business Development types - MVP proposed KPIs

import type { ReportingFrequency } from "./index";

export const BUSINESS_DEVELOPMENT_DEPARTMENT = "Business Development" as const;

export const BD_SECTION_KEYS = ["leads", "opportunities"] as const;

export type BdSectionKey = (typeof BD_SECTION_KEYS)[number];

export const BD_SECTION_LABELS: Record<BdSectionKey, string> = {
  leads: "Leads",
  opportunities: "Active Projects",
};

/** One-line explanation shown on each section, so a manager knows what the
 *  register is for before opening it. */
export const BD_SECTION_PURPOSE: Record<BdSectionKey, string> = {
  leads:
    "Who asked about Buhle, where they came from, and how far each has got, including any proposal. A lead saved as Converted becomes an Active Project.",
  opportunities:
    "Live projects, their value and how long since anyone touched them. One row per project; a client can have several projects.",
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
  /** How far the proposal has got. Chosen while the lead's status is
   *  Proposal, and kept afterwards so a won or lost proposal still counts. */
  proposalStage?: string;
  /** Proposal stage changes made in this demo session, newest last. */
  proposalStageChanges?: { from: string; to: string; at: string; by: string }[];
  proposalValue?: number | null;
  proposalDateSubmitted?: string;
  expectedDecisionDate?: string;
  whatWasWon?: string;
  lostReason?: string;
  nextAction?: string;
  nextActionDate?: string;
  /** Optional note, used when a project is returned to Leads. */
  notes?: string;
}

/** One time the funder was contacted. */
export interface ProjectContact {
  id?: string;
  date: string;
  /** 24-hour "HH:MM". Contacts saved before times were kept read as 00:00. */
  time?: string;
  channel: string;
  note?: string;
  /** Held in memory only, as a data URL. */
  screenshot?: { name: string; dataUrl: string };
  createdAt?: string;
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
  /** Set when this project was created from a Converted lead. While it is
   *  set, saving that lead again does not create a second project. */
  sourceLeadId?: string;
  /** 25, 50, 75 or 100, kept in step with the stage. */
  percentComplete?: number;
  /** When the work was won. */
  awardDate?: string;
  businessCategory?: string;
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
  contacts?: ProjectContact[];
  nextAction?: string;
  nextActionDate?: string;
  notes?: string;
  /** Optional close-out date for a project that has reached its end. */
  closeOutDate?: string;
}

export interface BdLeadsData extends BdSectionEnvelope {
  leads: Lead[];
}

export interface BdOpportunitiesData extends BdSectionEnvelope {
  opportunities: Opportunity[];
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
  sectionStates?: Record<BdSectionKey, BdSectionState>;
}

export const BD_KPI_IDS = {
  activeOpportunities: "bd-active-opportunities",
  pipelineValue: "bd-pipeline-value",
  newLeads: "bd-new-leads",
  proposalsSubmitted: "bd-proposals-submitted",
  proposalWinRate: "bd-proposal-win-rate",
  newBusinessWon: "bd-new-business-won",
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
  /** How far a proposal has got, chosen on a lead with status Proposal. */
  proposalStages: string[];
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
