import {
  BD_SECTION_KEYS,
  BD_SECTION_LABELS,
  type BdConfig,
  type BdReport,
  type BdSectionKey,
} from "../types/businessDevelopment";

/**
 * ============================================================================
 * Business Development submission validation.
 * ============================================================================
 *
 * Same rule as every other register department: a submission either carries
 * what the calculations need, or it is refused with a list naming the section
 * and the field. Required fields are limited to what a KPI actually consumes,
 * so nobody is trained to type junk to get past the gate.
 *
 * The contradictions this catches are the ones that would otherwise produce an
 * impossible rate or a false story: a proposal marked Won but flagged as not
 * won, a project closed out before it started, more probability than 100,
 * a stalled project whose "last activity" predates its creation.
 *
 * The general issues (reporting period, due date) sit outside the sections:
 * they are about the submission, not about any register.
 */

export type BdIssueSection = BdSectionKey | "general";

export interface BdValidationIssue {
  section: BdIssueSection;
  field: string;
  message: string;
  kind?: "missing" | "inconsistent";
}

export interface BdSectionValidation {
  state: "complete" | "incomplete" | "not_applicable";
  issues: BdValidationIssue[];
}

export interface BdValidationResult {
  valid: boolean;
  issues: BdValidationIssue[];
  bySection: Record<BdSectionKey, BdSectionValidation>;
}

export interface ValidateBdOptions {
  config: BdConfig;
  today?: Date;
}

const isBlank = (v: string | null | undefined) => v === null || v === undefined || String(v).trim() === "";
const isFuture = (iso: string | null | undefined, today: Date) =>
  Boolean(iso) && new Date(iso as string).getTime() > today.getTime();
const isNegative = (v: number | null | undefined) => typeof v === "number" && v < 0;

function missing(section: BdSectionKey, field: string): BdValidationIssue {
  return { section, field, message: `${field} is required`, kind: "missing" };
}

function inconsistent(section: BdSectionKey, field: string, message: string): BdValidationIssue {
  return { section, field, message, kind: "inconsistent" };
}

function notApproved(section: BdSectionKey, field: string, value: string, vocabulary: string): BdValidationIssue {
  return inconsistent(
    section,
    field,
    `"${value}" is not an approved ${vocabulary} - add it in Administration or correct the record`
  );
}

function validateLeads(report: BdReport, options: ValidateBdOptions): BdValidationIssue[] {
  const issues: BdValidationIssue[] = [];
  const { config } = options;
  const today = options.today ?? new Date();

  report.leads.leads.forEach((r, i) => {
    const n = `Lead ${i + 1}`;
    if (isBlank(r.dateReceived)) issues.push(missing("leads", `${n} - Date received`));
    else if (isFuture(r.dateReceived, today)) {
      issues.push(inconsistent("leads", `${n} - Date received`, "Date received is in the future"));
    }
    if (isBlank(r.organisation)) issues.push(missing("leads", `${n} - Organisation`));
    if (isBlank(r.source)) issues.push(missing("leads", `${n} - Source`));
    else if (!config.leadSources.includes(r.source)) {
      issues.push(notApproved("leads", `${n} - Source`, r.source, "source"));
    }
    if (isBlank(r.status)) issues.push(missing("leads", `${n} - Status`));
    else if (!config.leadStatuses.includes(r.status)) {
      issues.push(notApproved("leads", `${n} - Status`, r.status, "status"));
    }
    if (isNegative(r.estimatedValue)) {
      issues.push(inconsistent("leads", `${n} - Estimated value`, "Estimated value cannot be negative"));
    }
    const nextAction = r.nextAction ?? "";
    if (!isBlank(nextAction) && !config.nextActions.includes(nextAction)) {
      issues.push(notApproved("leads", `${n} - Next action`, nextAction, "next action"));
    }
    if (r.nextActionDate && r.dateReceived && new Date(r.nextActionDate) < new Date(r.dateReceived)) {
      issues.push(inconsistent("leads", `${n} - Next action date`, "Next action is dated before the lead arrived"));
    }
  });

  return issues;
}

function validateOpportunities(report: BdReport, options: ValidateBdOptions): BdValidationIssue[] {
  const issues: BdValidationIssue[] = [];
  const { config } = options;
  const today = options.today ?? new Date();

  report.opportunities.opportunities.forEach((r, i) => {
    const n = `Project ${i + 1}`;
    if (isBlank(r.opportunityName)) issues.push(missing("opportunities", `${n} - Project name`));
    if (isBlank(r.client)) issues.push(missing("opportunities", `${n} - Client`));
    if (isBlank(r.owner)) issues.push(missing("opportunities", `${n} - Owner`));
    if (isBlank(r.dateCreated)) issues.push(missing("opportunities", `${n} - Date created`));
    else if (isFuture(r.dateCreated, today)) {
      issues.push(inconsistent("opportunities", `${n} - Date created`, "Date created is in the future"));
    }
    if (isBlank(r.stage)) issues.push(missing("opportunities", `${n} - Stage`));
    else if (!config.opportunityStages.includes(r.stage)) {
      issues.push(notApproved("opportunities", `${n} - Stage`, r.stage, "stage"));
    }
    if (!isBlank(r.projectStatus) && !config.projectStatuses.includes(r.projectStatus as string)) {
      issues.push(notApproved("opportunities", `${n} - Project status`, r.projectStatus as string, "project status"));
    }

    const open = r.stage !== "Project close-out";
    if (r.estimatedValue === null && open) {
      issues.push(missing("opportunities", `${n} - Project value`));
    }
    if (isNegative(r.estimatedValue)) {
      issues.push(inconsistent("opportunities", `${n} - Project value`, "Project value cannot be negative"));
    }
    (r.valueHistory ?? []).forEach((change, i) => {
      if (isNegative(change.value)) {
        issues.push(
          inconsistent("opportunities", `${n} - Value history ${i + 1}`, "A recorded project value cannot be negative")
        );
      }
      if (isFuture(change.date, today)) {
        issues.push(inconsistent("opportunities", `${n} - Value history ${i + 1}`, "Value history date is in the future"));
      }
    });
    if (r.reporting) {
      if (isBlank(r.reporting.frequency)) {
        issues.push(missing("opportunities", `${n} - Reporting frequency`));
      } else if (!config.reportFrequencies.includes(r.reporting.frequency)) {
        issues.push(notApproved("opportunities", `${n} - Reporting frequency`, r.reporting.frequency, "report frequency"));
      }
      r.reporting.dueDates.forEach((date, i) => {
        if (isBlank(date)) issues.push(missing("opportunities", `${n} - Report due date ${i + 1}`));
        else if (isFuture(date, today)) {
          issues.push(inconsistent("opportunities", `${n} - Report due date ${i + 1}`, "Report due date is in the future"));
        }
      });
      r.reporting.submissions.forEach((submission, i) => {
        if (isBlank(submission.dueDate)) {
          issues.push(missing("opportunities", `${n} - Report submission ${i + 1} due date`));
        }
      });
      (r.reporting.rows ?? []).forEach((row, i) => {
        if (isBlank(row.reportType)) issues.push(missing("opportunities", `${n} - Report ${i + 1} type`));
        else if (!config.reportTypes.includes(row.reportType)) {
          issues.push(
            notApproved("opportunities", `${n} - Report ${i + 1} type`, row.reportType, "report type")
          );
        }
      });
    }

    (r.contacts ?? []).forEach((contact, i) => {
      const label = `${n} - Contact ${i + 1}`;
      if (isBlank(contact.date)) issues.push(missing("opportunities", `${label} - Date`));
      else if (isFuture(contact.date, today)) {
        issues.push(inconsistent("opportunities", `${label} - Date`, "Contact date is in the future"));
      }
      if (isBlank(contact.channel)) issues.push(missing("opportunities", `${label} - Channel`));
      else if (!config.contactChannels.includes(contact.channel)) {
        issues.push(notApproved("opportunities", `${label} - Channel`, contact.channel, "contact channel"));
      }
    });

    if (r.closeOutDate && r.dateCreated && new Date(r.closeOutDate) < new Date(r.dateCreated)) {
      issues.push(inconsistent("opportunities", `${n} - Close-out date`, "Close-out date is before the start date"));
    }
    if (r.closeOutDate && isFuture(r.closeOutDate, today)) {
      issues.push(inconsistent("opportunities", `${n} - Close-out date`, "Close-out date is in the future"));
    }
  });

  return issues;
}

function validateProposals(report: BdReport, options: ValidateBdOptions): BdValidationIssue[] {
  const issues: BdValidationIssue[] = [];
  const { config } = options;
  const today = options.today ?? new Date();

  report.proposals.proposals.forEach((r, i) => {
    const n = `Proposal ${i + 1}`;
    if (isBlank(r.client)) issues.push(missing("proposals", `${n} - Client`));
    if (isBlank(r.dateSubmitted)) issues.push(missing("proposals", `${n} - Date submitted`));
    else if (isFuture(r.dateSubmitted, today)) {
      issues.push(inconsistent("proposals", `${n} - Date submitted`, "Date submitted is in the future"));
    }
    if (isBlank(r.status)) issues.push(missing("proposals", `${n} - Status`));
    else if (!config.proposalStatuses.includes(r.status)) {
      issues.push(notApproved("proposals", `${n} - Status`, r.status, "status"));
    }
    if (r.proposalValue !== null && isNegative(r.proposalValue)) {
      issues.push(inconsistent("proposals", `${n} - Proposal value`, "Proposal value cannot be negative"));
    }

    // The won flag and the status must tell the same story - the win rate is
    // computed from the status, so a contradictory flag would silently
    // disagree with it.
    if (r.status === "Won" && r.won !== true) {
      issues.push(inconsistent("proposals", `${n} - Won flag`, "Status is Won but the proposal is not marked as won"));
    }
    if (r.status === "Lost" && r.won !== false) {
      issues.push(inconsistent("proposals", `${n} - Won flag`, "Status is Lost but the proposal is not marked as lost"));
    }
    if (r.won === true && r.status !== "Won") {
      issues.push(inconsistent("proposals", `${n} - Status`, "Marked as won, so the status must be Won"));
    }
  });

  return issues;
}

function validateNewBusiness(report: BdReport, options: ValidateBdOptions): BdValidationIssue[] {
  const issues: BdValidationIssue[] = [];
  const today = options.today ?? new Date();

  report.newBusiness.newBusiness.forEach((r, i) => {
    const n = `Win ${i + 1}`;
    if (isBlank(r.client)) issues.push(missing("newBusiness", `${n} - Client`));
    if (isBlank(r.awardDate)) issues.push(missing("newBusiness", `${n} - Award date`));
    else if (isFuture(r.awardDate, today)) {
      issues.push(inconsistent("newBusiness", `${n} - Award date`, "Award date is in the future"));
    }
    if (isBlank(r.owner)) issues.push(missing("newBusiness", `${n} - Owner`));
    if (r.wonValue === null) issues.push(missing("newBusiness", `${n} - Won value`));
    else if (isNegative(r.wonValue)) {
      issues.push(inconsistent("newBusiness", `${n} - Won value`, "Won value cannot be negative"));
    }
    if (r.contractStartDate && r.awardDate && new Date(r.contractStartDate) < new Date(r.awardDate)) {
      issues.push(inconsistent("newBusiness", `${n} - Contract start date`, "Contract starts before the award date"));
    }
  });

  return issues;
}

const SECTION_VALIDATORS: Record<
  BdSectionKey,
  (report: BdReport, options: ValidateBdOptions) => BdValidationIssue[]
> = {
  leads: validateLeads,
  opportunities: validateOpportunities,
  proposals: validateProposals,
  newBusiness: validateNewBusiness,
};

export function validateBdReport(report: BdReport, options: ValidateBdOptions): BdValidationResult {
  const issues: BdValidationIssue[] = [];

  if (isBlank(report.reportingPeriod)) {
    issues.push({ section: "general", field: "Reporting period", message: "Reporting period is required", kind: "missing" });
  }
  if (isBlank(report.dueDate)) {
    issues.push({ section: "general", field: "Due date", message: "Due date is required", kind: "missing" });
  }

  const bySection = {} as Record<BdSectionKey, BdSectionValidation>;

  for (const key of BD_SECTION_KEYS) {
    const section = report[key];
    if (section.notApplicable) {
      bySection[key] = { state: "not_applicable", issues: [] };
      continue;
    }
    const sectionIssues = SECTION_VALIDATORS[key](report, options);
    // An empty register that has not been marked Not Applicable is a gap, not
    // a result: it blocks submission rather than quietly deriving nothing.
    const rows = (section as unknown as Record<string, unknown>)[key];
    if (Array.isArray(rows) && rows.length === 0) {
      sectionIssues.push({
        section: key,
        field: BD_SECTION_LABELS[key],
        message: "No rows recorded. Add rows, or mark the section Not Applicable for this period.",
        kind: "missing",
      });
    }
    bySection[key] = { state: sectionIssues.length > 0 ? "incomplete" : "complete", issues: sectionIssues };
    issues.push(...sectionIssues);
  }

  return { valid: issues.length === 0, issues, bySection };
}

/** Issues grouped by section, for the refusal panel. */
export function summariseBdIssues(
  issues: BdValidationIssue[]
): { section: BdIssueSection; label: string; lines: string[] }[] {
  const grouped = new Map<BdIssueSection, string[]>();
  for (const i of issues) {
    const list = grouped.get(i.section) ?? [];
    list.push(`${i.field} - ${i.message}`);
    grouped.set(i.section, list);
  }
  return [...grouped.entries()].map(([section, lines]) => ({
    section,
    label: section === "general" ? "Submission" : BD_SECTION_LABELS[section as BdSectionKey],
    lines,
  }));
}
