import { formatDate } from "./format";
import { formatMoney } from "./format";
import { getStatusForValue } from "./kpiEngine";
import { blankLead, blankOpportunity, DEFAULT_BD_CONFIG, LEAD_STATUS_CONVERTED } from "./businessDevelopmentSeed";
import {
  BD_KPI_IDS,
  BD_SECTION_KEYS,
  BD_SECTION_LABELS,
  type BdConfig,
  type BdReport,
  type BdSectionEnvelope,
  type BdSectionKey,
  type Lead,
  type Opportunity,
} from "../types/businessDevelopment";
import type { Kpi } from "../types";

/**
 * ============================================================================
 * Business Development engine - derives every BD KPI from the two registers.
 * ============================================================================
 *
 * The governing rule every other register department applies, and the one the
 * BD dashboard was previously missing: nothing typed survives as a KPI, and a
 * figure the registers cannot support is left uncalculated with the reason
 * attached rather than reported as zero.
 *
 * The conversions deserve naming, because they are where a BD dashboard
 * usually goes wrong:
 *
 *  - WIN RATE vs CONVERSION RATE. "Proposal Win Rate" divides by proposals
 *    that have been DECIDED - a proposal awaiting the client's answer is not a
 *    loss. "Proposal Conversion Rate" divides by ALL proposals sent, which is
 *    the stricter number and the one that falls while work is in flight. Both
 *    are shown so neither can be quoted as "the" rate.
 *
 *  - STALLING IS MEASURED IN ACTIVITY, NOT AGE. An opportunity opened last
 *    month with no activity since is stalled; one opened last year that was
 *    touched yesterday is not. The configured threshold (default 30 days) is
 *    read from configuration rather than hard-coded.
 *
 *  - DAYS TO CLOSE COMES ONLY FROM WON OPPORTUNITIES. Averaging in deals still
 *    open would report a partial number as a completed one.
 */

const pct = (num: number, den: number) => (den > 0 ? (num / den) * 100 : null);
const round1 = (v: number) => Math.round(v * 10) / 10;
const dayMs = 86_400_000;

/** Rands, spaced thousands, no cents. Used in the client history lines. */
const currency = (value: number) => formatMoney(value);

/** Statuses in which a third meeting really does mean the lead is stuck.
 *  Named so the warning and any future rule use exactly the same set. */
export const LEAD_ATTENTION_STATUSES: readonly string[] = ["New", "Contacted"];

/** Converted leads grouped by the next action that was reached. */
export function convertedByNextAction(leads: Lead[]): Record<string, number> {
  const groups: Record<string, number> = {
    "Meeting 1": 0,
    "Meeting 2": 0,
    "Meeting 3": 0,
    Proposal: 0,
  };
  leads
    .filter((lead) => lead.status === "Converted")
    .forEach((lead) => {
      const key = lead.nextAction && keyIsTracked(lead.nextAction) ? lead.nextAction : "Proposal";
      groups[key] += 1;
    });
  return groups;
}

function keyIsTracked(action: string): action is "Meeting 1" | "Meeting 2" | "Meeting 3" | "Proposal" {
  return ["Meeting 1", "Meeting 2", "Meeting 3", "Proposal"].includes(action);
}

/** A non-blocking warning shown on a lead row when the third meeting has been
 *  reached but the lead has not progressed. */
export function leadAttention(lead: Lead): string | null {
  if (lead.nextAction === "Meeting 3" && LEAD_ATTENTION_STATUSES.includes(lead.status)) {
    return "Third meeting reached and the lead has not progressed. Consider changing approach.";
  }
  return null;
}

// ---------------------------------------------------------------------------
// Section summaries - the read-only figures shown under each register
// ---------------------------------------------------------------------------

export interface BDLeadSummary {
  count: number;
  converted: number;
  convertedPct: number | null;
  bySource: { source: string; count: number }[];
  estimatedValue: number | null;
}

export interface BDOpportunitySummary {
  total: number;
  active: number;
  closed: number;
  pipelineValue: number;
  stalled: number;
  awaitingFundingOverdue: number;
  awaitingFundingMaxDays: number;
  minContactsPerQuarter: number;
  /** Reports expected from the projects' reporting schedules. */
  reportsDue: number;
  reportsOnTime: number;
  reportsOverdue: number;
  byStage: { stage: string; count: number; value: number }[];
}

/** Counted from the proposal stage on each lead. */
export interface BDProposalSummary {
  /** Proposals sent: any stage other than Not set and Drafted. */
  total: number;
  decided: number;
  won: number;
  lost: number;
  undecided: number;
  submittedValue: number | null;
  winRatePct: number | null;
  conversionRatePct: number | null;
}

export interface BDNewBusinessSummary {
  total: number;
  totalValue: number;
}

export interface BdSummaries {
  leads: BDLeadSummary | null;
  opportunities: BDOpportunitySummary | null;
  proposals: BDProposalSummary | null;
  newBusiness: BDNewBusinessSummary | null;
}

const sumOf = (values: (number | null | undefined)[]): number | null => {
  const present = values.filter((v): v is number => typeof v === "number");
  return present.length > 0 ? present.reduce((s, v) => s + v, 0) : null;
};

export function summariseLeads(report: BdReport): BDLeadSummary | null {
  const rows = report.leads.leads;
  if (rows.length === 0) return null;
  const converted = rows.filter((r) => r.status === "Converted").length;
  const bySource = new Map<string, number>();
  rows.forEach((r) => bySource.set(r.source, (bySource.get(r.source) ?? 0) + 1));
  return {
    count: rows.length,
    converted,
    convertedPct: pct(converted, rows.length),
    bySource: [...bySource.entries()].map(([source, count]) => ({ source, count })),
    estimatedValue: sumOf(rows.map((r) => r.estimatedValue)),
  };
}

const REPORTS_PER_YEAR: Record<string, number> = {
  Monthly: 12,
  Quarterly: 4,
  "Six-monthly": 2,
  Annually: 1,
};

/** Old drafts store dueDates plus submissions; newer drafts store one row per
 *  report. Both shapes read through this helper so nothing has to be migrated
 *  on load and old demo drafts keep working. */
export function reportRowsFor(
  reporting: Opportunity["reporting"]
): { id: string; reportType: string; dueDate: string; submittedDate?: string; onTime?: boolean }[] {
  if (!reporting) return [];
  if (reporting.rows?.length) return reporting.rows;
  return reporting.dueDates.map((dueDate, index) => {
    const submission = reporting.submissions.find((s) => s.dueDate === dueDate && Boolean(s.submittedDate));
    return {
      id: `legacy-${index}`,
      reportType: "Progress report",
      dueDate,
      submittedDate: submission?.submittedDate,
    };
  });
}

/** Due dates in the past with no actual submission date recorded. */
export interface ProjectReportRow {
  project: string;
  client: string;
  frequency: string;
  dueDate: string;
  submittedDate: string | null;
  status: "On time" | "Late" | "Overdue" | "Due";
}

/** Every due date in the project registers, with its actual submission where
 *  one was recorded. This is the report register Zamo asked to see "all of
 *  them … in their own tab" - it is read live from the submitted rows, not
 *  typed again. Date strings are ISO, so they sort and compare directly. */
export function projectReportRows(projects: Opportunity[], today: Date = new Date()): ProjectReportRow[] {
  const rows: ProjectReportRow[] = [];
  for (const project of projects) {
    const reporting = project.reporting;
    if (!reporting) continue;
    for (const row of reportRowsFor(reporting)) {
      const dueDate = row.dueDate;
      if (!dueDate) continue;
      const submittedDate = row.submittedDate ?? null;
      const status: ProjectReportRow["status"] = submittedDate
        ? submittedDate <= dueDate
          ? "On time"
          : "Late"
        : new Date(dueDate).getTime() < today.getTime()
          ? "Overdue"
          : "Due";
      rows.push({
        project: project.opportunityName,
        client: project.client,
        frequency: reporting.frequency,
        dueDate,
        submittedDate,
        status,
      });
    }
  }
  return rows.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function overdueReports(project: Opportunity, today: Date = new Date()): number {
  return reportRowsFor(project.reporting).filter((row) => {
    if (!row.dueDate || new Date(row.dueDate).getTime() >= today.getTime()) return false;
    return !row.submittedDate;
  }).length;
}

/** Expected reports from a project's frequency over its span to date. */
export function expectedReports(project: Opportunity, today: Date): number {
  const rate = REPORTS_PER_YEAR[project.reporting?.frequency ?? "Monthly"] ?? 12;
  const start = new Date(project.dateCreated).getTime();
  const end = project.closeOutDate
    ? Math.min(new Date(project.closeOutDate).getTime(), today.getTime())
    : today.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.max(1, Math.ceil((end - start) / dayMs / (365 / rate)));
}

/** A submission is on time when its written flag says so, or when the actual
 *  date is on or before the due date. */
function onTimeSubmissions(project: Opportunity): number {
  return reportRowsFor(project.reporting).filter((row) =>
    Boolean(row.submittedDate && row.submittedDate <= row.dueDate)
  ).length;
}

/** A project is below contact when it has fewer than the configured minimum
 *  of contacts in the last 90 days. Counting activity, not age, means an old
 *  project that is still being worked is not reported as abandoned. */
export function projectBelowContact(project: Opportunity, config: BdConfig, today: Date = new Date()): boolean {
  const windowStart = today.getTime() - 90 * dayMs;
  const recent = (project.contacts ?? []).filter((c) => {
    const at = new Date(c.date).getTime();
    return Number.isFinite(at) && at >= windowStart && at <= today.getTime();
  }).length;
  return recent < config.minContactsPerQuarter;
}

/** Contacts logged against a project in the last 90 days. The same window the
 *  below-contact test uses, so the figure on the record and the KPI agree. */
export function contactsThisQuarter(project: Opportunity, today: Date = new Date()): number {
  const windowStart = today.getTime() - 90 * dayMs;
  return (project.contacts ?? []).filter((c) => {
    const at = new Date(c.date).getTime();
    return Number.isFinite(at) && at >= windowStart && at <= today.getTime();
  }).length;
}

export interface ProjectReportProgress {
  total: number;
  onTime: number;
  late: number;
  overdue: number;
  upcoming: number;
  submitted: number;
}

/** One project's reporting schedule split into the four states a progress bar
 *  needs. Derived from the due dates and the submissions recorded against
 *  them - on time is submitted on or before the due date, overdue is a past
 *  due date with no submission at all. */
export function projectReportProgress(project: Opportunity, today: Date = new Date()): ProjectReportProgress {
  const rows = reportRowsFor(project.reporting).filter((row) => row.dueDate);
  let onTime = 0;
  let late = 0;
  let overdue = 0;
  let upcoming = 0;
  for (const row of rows) {
    const dueDate = row.dueDate;
    if (row.submittedDate) {
      if (row.submittedDate <= dueDate) onTime += 1;
      else late += 1;
    } else if (new Date(dueDate).getTime() < today.getTime()) overdue += 1;
    else upcoming += 1;
  }
  return { total: rows.length, onTime, late, overdue, upcoming, submitted: onTime + late };
}

/** The sentence that must accompany the bar, so the progress is never colour
 *  alone: "3 of 4 reports submitted, 1 overdue". */
export function projectReportProgressText(progress: ProjectReportProgress): string {
  if (progress.total === 0) return "No reporting schedule set";
  const base = `${progress.submitted} of ${progress.total} reports submitted`;
  return progress.overdue > 0 ? `${base}, ${progress.overdue} overdue` : base;
}

/** A project waiting for funding beyond the configured limit. */
export function projectAwaitingFundingOverdue(
  project: Opportunity,
  config: BdConfig,
  today: Date = new Date()
): boolean {
  if (project.stage !== "Awaiting funding") return false;
  const started = new Date(project.dateCreated).getTime();
  return Number.isFinite(started) && today.getTime() - started > config.awaitingFundingMaxDays * dayMs;
}

export function summariseOpportunities(
  report: BdReport,
  config: BdConfig,
  today: Date = new Date()
): BDOpportunitySummary | null {
  const rows = report.opportunities.opportunities;
  if (rows.length === 0) return null;

  const active = rows.filter((r) => r.stage !== "Project close-out");
  const closed = rows.filter((r) => r.stage === "Project close-out");
  const stalled = active.filter((o) => projectBelowContact(o, config, today)).length;
  const awaitingFundingOverdue = active.filter((o) => projectAwaitingFundingOverdue(o, config, today)).length;

  const byStage = new Map<string, { count: number; value: number }>();
  rows.forEach((r) => {
    const entry = byStage.get(r.stage) ?? { count: 0, value: 0 };
    entry.count += 1;
    entry.value += r.estimatedValue ?? 0;
    byStage.set(r.stage, entry);
  });

  return {
    total: rows.length,
    active: active.length,
    closed: closed.length,
    pipelineValue: active.reduce((sum, o) => sum + (o.estimatedValue ?? 0), 0),
    stalled,
    awaitingFundingOverdue,
    awaitingFundingMaxDays: config.awaitingFundingMaxDays,
    minContactsPerQuarter: config.minContactsPerQuarter,
    reportsDue: active.reduce((sum, o) => sum + expectedReports(o, today), 0),
    reportsOnTime: active.reduce((sum, o) => sum + onTimeSubmissions(o), 0),
    reportsOverdue: active.reduce((sum, o) => sum + overdueReports(o, today), 0),
    byStage: [...byStage.entries()].map(([stage, v]) => ({ stage, ...v })),
  };
}

const NOT_YET_SENT = ["Not set", "Drafted"];

/** Null when no lead carries a proposal stage at all. */
export function summariseProposals(report: BdReport): BDProposalSummary | null {
  const staged = report.leads.leads.filter((lead) => lead.proposalStage);
  if (staged.length === 0) return null;
  const rows = staged.filter((lead) => !NOT_YET_SENT.includes(lead.proposalStage as string));
  const won = rows.filter((lead) => lead.proposalStage === "Won").length;
  const lost = rows.filter((lead) => lead.proposalStage === "Lost").length;
  return {
    total: rows.length,
    decided: won + lost,
    won,
    lost,
    undecided: rows.length - won - lost,
    submittedValue: sumOf(rows.map((lead) => lead.proposalValue)),
    winRatePct: pct(won, won + lost),
    conversionRatePct: pct(won, rows.length),
  };
}

/** The first day of a "October 2026" style period, or null for any other label. */
function periodStart(label: string): string | null {
  const match = /^([A-Za-z]+) (\d{4})$/.exec(label.trim());
  if (!match) return null;
  const month = new Date(`${match[1]} 1, ${match[2]}`).getMonth();
  return Number.isNaN(month) ? null : `${match[2]}-${String(month + 1).padStart(2, "0")}-01`;
}

/** Projects created from converted leads and awarded from the start of the
 *  reporting month. Wins from earlier months were reported then. */
export function newBusinessProjects(report: BdReport): Opportunity[] {
  const from = periodStart(report.reportingPeriod);
  return report.opportunities.opportunities.filter(
    (project) => project.sourceLeadId && (!from || (project.awardDate || project.dateCreated) >= from)
  );
}

export function summariseNewBusiness(report: BdReport): BDNewBusinessSummary | null {
  const rows = newBusinessProjects(report);
  if (rows.length === 0) return null;
  return { total: rows.length, totalValue: rows.reduce((sum, r) => sum + (r.estimatedValue ?? 0), 0) };
}

// ---------------------------------------------------------------------------
// KPI computation
// ---------------------------------------------------------------------------

/** Turns a Converted lead into an Active Project row. The source lead id is
 *  the guard that stops one lead creating two projects. */
export function leadToProject(lead: Lead, today: Date = new Date()): Opportunity {
  const date = today.toISOString().slice(0, 10);
  const value = lead.proposalValue ?? lead.estimatedValue ?? null;
  return {
    ...blankOpportunity(),
    id: `bd-project-from-${lead.id}`,
    opportunityName: lead.whatWasWon?.trim() && lead.whatWasWon !== "Contract awarded" ? lead.whatWasWon.trim() : lead.organisation,
    client: lead.organisation,
    contact: lead.contact,
    source: lead.source,
    estimatedValue: value,
    valueHistory: value === null ? [] : [{ date, value, changedBy: lead.owner }],
    stage: "Awaiting funding",
    percentComplete: 25,
    dateCreated: date,
    awardDate: date,
    owner: lead.owner,
    sourceLeadId: lead.id,
  };
}

/** Adds the project for a Converted lead, once. */
export function projectForConvertedLead(report: BdReport, lead: Lead, today: Date = new Date()): Opportunity | null {
  if (lead.status !== LEAD_STATUS_CONVERTED) return null;
  if (report.opportunities.opportunities.some((p) => p.sourceLeadId === lead.id)) return null;
  const project = leadToProject(lead, today);
  // A lead can be converted again after its project was removed or returned.
  return report.opportunities.opportunities.some((p) => p.id === project.id)
    ? { ...project, id: `${project.id}-${today.getTime().toString(36)}` }
    : project;
}

/** Returns an over-funding project to the Leads register. The new lead keeps
 *  the client, value and owner, and names the project it came from. */
export function projectToLead(project: Opportunity, config: BdConfig, today: Date = new Date()): Lead {
  const source = config.leadSources.includes("Existing client") ? "Existing client" : "Other";
  return {
    ...blankLead(),
    id: `bd-lead-from-${project.id}`,
    dateReceived: today.toISOString().slice(0, 10),
    organisation: project.client,
    contact: project.contact ?? "",
    source: source as Lead["source"],
    estimatedValue: project.estimatedValue,
    owner: project.owner,
    status: config.leadStatuses[0] ?? "New",
    nextAction: "",
    notes: `Returned from project ${project.opportunityName}.`,
  };
}

export type ClientHistoryKind = "lead" | "proposal" | "project" | "contact" | "alert";

export interface ClientHistoryEvent {
  /** ISO timestamp. Date-only sources are normalised to midnight UTC so the
   *  whole history sorts on one scale. */
  at: string;
  kind: ClientHistoryKind;
  /** What happened, in the client's own terms. */
  label: string;
  /** The record the event came from, so a long history stays readable. */
  record?: string;
  /** Who made the change, where the register recorded it. */
  by?: string;
}

const sameClient = (a: string | undefined, b: string) =>
  (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

/** A date-only string becomes midnight; a full ISO timestamp is kept as is. */
function atFrom(value: string | undefined | null): string | null {
  if (!value) return null;
  const text = String(value);
  const iso = text.length <= 10 ? `${text}T00:00:00.000Z` : text;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

/**
 * Everything the registers know about one client, newest first.
 *
 * This is the CRM view a BD manager asks for when a client phones: when they
 * first appeared, every status the lead moved through, every proposal and
 * what happened to it, when the project started, how its value changed, who
 * has spoken to them, and which reports are outstanding. It reads the three
 * registers and derives nothing new - a pure function over one report, so the
 * same history can be shown inside a lead, a proposal, a project, or the
 * derived client list without four different answers.
 *
 * Matching is case-insensitive and trimmed, because "Thornhill Agri Services"
 * and "thornhill agri services " are one client to everyone except a string
 * comparison.
 */
export function buildClientHistory(
  report: BdReport,
  clientName: string,
  today: Date = new Date()
): ClientHistoryEvent[] {
  const name = clientName.trim();
  if (!name) return [];
  const events: ClientHistoryEvent[] = [];
  const push = (at: string | null, kind: ClientHistoryKind, label: string, record?: string, by?: string) => {
    if (at) events.push({ at, kind, label, record, by });
  };

  for (const lead of report.leads.leads) {
    if (!sameClient(lead.organisation, name)) continue;
    const record = lead.organisation;
    push(atFrom(lead.createdAt ?? lead.dateReceived), "lead", `Lead created from ${lead.source || "an enquiry"}`, record, lead.owner);
    for (const change of lead.statusChanges ?? []) {
      push(atFrom(change.at), "lead", `Lead status ${change.from || "not set"} -> ${change.to}`, record, change.by);
    }
    if (lead.proposalStage) {
      push(
        atFrom(lead.proposalDateSubmitted || lead.createdAt || lead.dateReceived),
        "proposal",
        lead.proposalValue === null || lead.proposalValue === undefined
          ? `Proposal: ${lead.proposalStage}`
          : `Proposal at ${currency(lead.proposalValue)}: ${lead.proposalStage}`,
        record,
        lead.owner
      );
    }
    for (const change of lead.proposalStageChanges ?? []) {
      push(atFrom(change.at), "proposal", `Proposal stage ${change.from || "not set"} -> ${change.to}`, record, change.by);
    }
  }

  for (const project of report.opportunities.opportunities) {
    if (!sameClient(project.client, name)) continue;
    const record = project.opportunityName || project.client;
    push(
      atFrom(project.createdAt ?? project.dateCreated),
      "project",
      project.estimatedValue === null
        ? "Project created"
        : `Project created at ${currency(project.estimatedValue)}`,
      record,
      project.owner
    );
    if (project.sourceLeadId && project.awardDate) {
      push(
        atFrom(project.awardDate),
        "proposal",
        project.estimatedValue === null
          ? `Business won: ${record}`
          : `Business won: ${record} at ${currency(project.estimatedValue)}`,
        record,
        project.owner
      );
    }
    for (const change of project.statusChanges ?? []) {
      push(atFrom(change.at), "project", `Stage ${change.from || "not set"} -> ${change.to}`, record, change.by);
    }
    for (const change of project.projectStatusChanges ?? []) {
      push(atFrom(change.at), "project", `Project status ${change.from || "not set"} -> ${change.to}`, record, change.by);
    }
    const history = project.valueHistory ?? [];
    history.forEach((change, index) => {
      const previous = index === 0 ? null : history[index - 1].value;
      push(
        atFrom(change.date),
        "project",
        previous === null
          ? `Project value set to ${currency(change.value)}`
          : `Project value ${currency(previous)} -> ${currency(change.value)}`,
        record,
        change.changedBy
      );
    });
    for (const contact of project.contacts ?? []) {
      push(atFrom(contact.date), "contact", `${contact.channel || "Contact"} logged`, record, project.owner);
    }
    const reporting = project.reporting;
    for (const dueDate of reporting?.dueDates ?? []) {
      const submission = (reporting?.submissions ?? []).find((s) => s.dueDate === dueDate && Boolean(s.submittedDate));
      if (submission?.submittedDate) {
        const late = submission.submittedDate > dueDate;
        push(
          atFrom(submission.submittedDate),
          late ? "alert" : "project",
          late ? `Report submitted late (due ${formatDate(dueDate)})` : "Report submitted on time",
          record,
          project.owner
        );
        continue;
      }
      const overdue = atFrom(dueDate);
      const isPast = overdue !== null && new Date(overdue).getTime() < today.getTime();
      push(overdue, isPast ? "alert" : "project", isPast ? "Report overdue" : "Report due", record, project.owner);
    }
  }

  return events.sort((a, b) => b.at.localeCompare(a.at));
}

/** A short plain-language summary of one register, generated from its rows.
 *  It is a starting point for the manager, never a verdict and never a KPI. */
export function generateBdSectionCommentary(
  report: BdReport,
  section: BdSectionKey,
  config: BdConfig = DEFAULT_BD_CONFIG,
  today: Date = new Date()
): string {
  if (section === "leads") {
    const rows = report.leads.leads;
    if (rows.length === 0) return "";
    const bySource = new Map<string, number>();
    const byAction = new Map<string, number>();
    rows.forEach((r) => {
      bySource.set(r.source, (bySource.get(r.source) ?? 0) + 1);
      const action = r.nextAction?.trim() || "no next action";
      byAction.set(action, (byAction.get(action) ?? 0) + 1);
    });
    const sources = [...bySource.entries()].map(([k, v]) => `${v} from ${k}`).join(", ");
    const actions = [...byAction.entries()].map(([k, v]) => `${v} x ${k}`).join(", ");
    const converted = rows.filter((r) => r.status === "Converted").length;
    const attention = rows.filter((r) => leadAttention(r)).length;
    const warning =
      attention > 0
        ? ` ${attention} lead${attention === 1 ? " needs" : "s need"} a change of approach.`
        : "";
    const byStage = convertedByNextAction(rows);
    const byStageText = Object.entries(byStage)
      .map(([stage, count]) => `${stage} ${count}`)
      .join(", ");
    const proposals = summariseProposals(report);
    const proposalText = proposals
      ? ` ${proposals.total} proposal${proposals.total === 1 ? "" : "s"} sent worth ${formatMoney(proposals.submittedValue ?? 0)}: ${proposals.won} won, ${proposals.lost} lost, ${proposals.undecided} awaiting a decision.`
      : "";
    return `${rows.length} leads recorded (${sources}). Next actions: ${actions}. ${converted} converted by stage reached: ${byStageText}.${proposalText}${warning}`;
  }
  const rows = report.opportunities.opportunities;
  if (rows.length === 0) return "";
  const byStage = new Map<string, number>();
  rows.forEach((r) => byStage.set(r.stage, (byStage.get(r.stage) ?? 0) + 1));
  const stages = [...byStage.entries()].map(([k, v]) => `${k} ${v}`).join(", ");
  const totalValue = rows.reduce((sum, r) => sum + (r.estimatedValue ?? 0), 0);
  const active = rows.filter((r) => r.stage !== "Project close-out");
  const belowContact = active.filter((r) => projectBelowContact(r, config, today)).length;
  const awaiting = active.filter((r) => projectAwaitingFundingOverdue(r, config, today)).length;
  const overdue = active.reduce((sum, r) => sum + overdueReports(r, today), 0);
  const won = summariseNewBusiness(report);
  const wonText = won
    ? ` ${won.total} won from converted leads this period worth ${formatMoney(won.totalValue)}.`
    : "";
  return `${rows.length} projects (${stages}) worth ${formatMoney(totalValue)}. ${belowContact} below minimum funder contact; ${awaiting} awaiting funding too long; ${overdue} project reports overdue.${wonText}`;
}

/** Fills empty commentary on registers that hold rows. A manager's edit is
 *  marked generated:false and is never overwritten by this helper. */
export function withGeneratedCommentary(
  report: BdReport,
  config: BdConfig = DEFAULT_BD_CONFIG,
  today: Date = new Date()
): BdReport {
  const next: BdReport = { ...report };
  for (const section of BD_SECTION_KEYS) {
    const data = next[section] as unknown as BdSectionEnvelope & Record<string, unknown>;
    const rows = data[section];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    // Only an empty box is filled. Once a manager has typed (or regenerated)
    // text, it is left alone even if the generated flag is false.
    if (data.commentary.trim() !== "") continue;
    data.commentary = generateBdSectionCommentary(next, section, config, today);
    data.commentaryGenerated = true;
  }
  return next;
}

/** All four section commentaries in one place, under their section names.
 *  Empty sections are skipped rather than shown as blank headings. */
export function combineBdCommentary(report: BdReport): string {
  return BD_SECTION_KEYS.map((section) => {
    const text = report[section].commentary.trim();
    return text ? `${BD_SECTION_LABELS[section]}: ${text}` : "";
  })
    .filter(Boolean)
    .join("\n");
}

export interface SkippedBdKpi {
  kpiId: string;
  reason: "no_data";
  detail: string;
}

export interface BdComputation {
  summaries: BdSummaries;
  entries: { kpiId: string; value: number }[];
  skipped: SkippedBdKpi[];
}

/** Which section each KPI is derived from. Used by the submission modal to
 *  tell the manager which register a figure on the review page came from. */
export const BD_SECTION_KPIS: Record<BdSectionKey, string[]> = {
  leads: [
    BD_KPI_IDS.newLeads,
    BD_KPI_IDS.leadToOpportunityConversion,
    BD_KPI_IDS.proposalsSubmitted,
    BD_KPI_IDS.proposalWinRate,
    BD_KPI_IDS.proposalConversionRate,
  ],
  opportunities: [
    BD_KPI_IDS.activeOpportunities,
    BD_KPI_IDS.pipelineValue,
    BD_KPI_IDS.opportunitiesStalled,
    BD_KPI_IDS.awaitingFundingOverdue,
    BD_KPI_IDS.projectReportsOverdue,
    BD_KPI_IDS.newBusinessWon,
  ],
};

export function computeBdKpis(
  report: BdReport,
  kpis: { id: string; name: string }[],
  config: BdConfig,
  today: Date = new Date()
): BdComputation {
  const summaries: BdSummaries = {
    leads: report.leads.notApplicable ? null : summariseLeads(report),
    opportunities: report.opportunities.notApplicable ? null : summariseOpportunities(report, config, today),
    proposals: report.leads.notApplicable ? null : summariseProposals(report),
    newBusiness: report.opportunities.notApplicable ? null : summariseNewBusiness(report),
  };

  const { leads, opportunities, proposals, newBusiness } = summaries;

  const values: Record<string, number | null> = {
    [BD_KPI_IDS.newLeads]: leads?.count ?? null,
    [BD_KPI_IDS.leadToOpportunityConversion]: leads?.convertedPct ?? null,
    [BD_KPI_IDS.activeOpportunities]: opportunities?.active ?? null,
    [BD_KPI_IDS.pipelineValue]: opportunities?.pipelineValue ?? null,
    [BD_KPI_IDS.opportunitiesStalled]: opportunities?.stalled ?? null,
    [BD_KPI_IDS.awaitingFundingOverdue]: opportunities?.awaitingFundingOverdue ?? null,
    [BD_KPI_IDS.projectReportsOverdue]: opportunities?.reportsOverdue ?? null,
    [BD_KPI_IDS.proposalsSubmitted]: proposals?.total ?? null,
    [BD_KPI_IDS.proposalWinRate]: proposals?.winRatePct ?? null,
    [BD_KPI_IDS.proposalConversionRate]: proposals?.conversionRatePct ?? null,
    [BD_KPI_IDS.newBusinessWon]: newBusiness?.totalValue ?? null,
  };

  const detailFor = (kpiId: string): string => {
    switch (kpiId) {
      case BD_KPI_IDS.newLeads:
      case BD_KPI_IDS.leadToOpportunityConversion:
        return report.leads.notApplicable
          ? "Lead reporting was marked Not Applicable for this period."
          : report.leads.leads.length === 0
            ? "No leads were recorded in the lead register."
            : "No lead carries a Converted status, so the conversion rate cannot be calculated.";
      case BD_KPI_IDS.proposalWinRate:
        return proposals && proposals.decided === 0
          ? "No proposal has been decided yet, so a win rate would divide by zero."
          : "No lead carries a proposal stage.";
      case BD_KPI_IDS.proposalsSubmitted:
        return "No lead carries a proposal stage.";
      case BD_KPI_IDS.proposalConversionRate:
        return "No proposal has been sent yet.";
      case BD_KPI_IDS.newBusinessWon:
        return "No project was created from a converted lead in this period.";
      default: {
        const name = kpis.find((k) => k.id === kpiId)?.name ?? kpiId;
        return `${name} cannot be derived from this submission.`;
      }
    }
  };

  const entries: { kpiId: string; value: number }[] = [];
  const skipped: SkippedBdKpi[] = [];
  for (const [kpiId, value] of Object.entries(values)) {
    if (value === null || Number.isNaN(value)) skipped.push({ kpiId, reason: "no_data", detail: detailFor(kpiId) });
    else entries.push({ kpiId, value: round1(value) });
  }

  return { summaries, entries, skipped };
}

/** The status a figure would get, for the live preview. Same rule as the other
 *  register departments: an unset threshold yields "threshold_unset", never a
 *  fabricated Green. */
export function previewBdStatus(kpi: Kpi | undefined, value: number | null) {
  if (!kpi || value === null) return { status: "no_data" as const, thresholdNote: "" };
  const status = getStatusForValue(kpi, value);
  if (status === "threshold_unset") {
    return {
      status,
      thresholdNote:
        "Threshold not configured - no approved limit has been set for this KPI, so no Green/Amber/Red verdict can be given. The figure will be recorded and monitored only.",
    };
  }
  return { status, thresholdNote: "" };
}

/** Figures that will raise an Early Warning on submission. */
export function bdKpisNeedingExplanation(
  computation: BdComputation,
  kpis: Kpi[]
): { kpiId: string; name: string; value: number; status: "amber" | "red" }[] {
  return computation.entries.flatMap(({ kpiId, value }) => {
    const kpi = kpis.find((k) => k.id === kpiId);
    const status = previewBdStatus(kpi, value).status;
    if (status !== "amber" && status !== "red") return [];
    return [{ kpiId, name: kpi?.name ?? kpiId, value, status }];
  });
}

// ---------------------------------------------------------------------------
// Percent complete
// ---------------------------------------------------------------------------

/** Each funding stage sits at one point on the percent-complete bar. */
export const STAGE_PERCENT: Record<Opportunity["stage"], number> = {
  "Awaiting funding": 25,
  Implementation: 50,
  Maintenance: 75,
  "Project close-out": 100,
};

export const PERCENT_STEPS: readonly number[] = Object.values(STAGE_PERCENT);

/** The stored figure, or the stage's own for a project saved without one. */
export function projectPercent(project: Pick<Opportunity, "stage" | "percentComplete">): number {
  return project.percentComplete ?? STAGE_PERCENT[project.stage] ?? 0;
}

export function snapPercent(value: number): number {
  return PERCENT_STEPS.reduce((best, step) => (Math.abs(step - value) < Math.abs(best - value) ? step : best));
}

export function stageForPercent(percent: number): Opportunity["stage"] {
  const snapped = snapPercent(percent);
  return (Object.keys(STAGE_PERCENT) as Opportunity["stage"][]).find((stage) => STAGE_PERCENT[stage] === snapped)!;
}

// ---------------------------------------------------------------------------
// Reports due
// ---------------------------------------------------------------------------

export type ReportState = "Submitted on time" | "Submitted late" | "Overdue" | "Due soon" | "Upcoming";

export const DUE_SOON_DAYS = 14;

/** Today's date where the user is, in the same form the registers store. */
export function localDate(today: Date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}`;
}

export function reportState(row: { dueDate: string; submittedDate?: string }, today: Date = new Date()): ReportState {
  if (row.submittedDate) return row.submittedDate <= row.dueDate ? "Submitted on time" : "Submitted late";
  if (!row.dueDate) return "Upcoming";
  const days = (new Date(row.dueDate).getTime() - today.getTime()) / dayMs;
  if (days < 0) return "Overdue";
  return days <= DUE_SOON_DAYS ? "Due soon" : "Upcoming";
}

export interface DueReport {
  projectId: string;
  projectName: string;
  rowId: string;
  reportType: string;
  /** The reporting cadence and the month the report falls due. */
  period: string;
  dueDate: string;
  state: ReportState;
}

/** Every report still to be submitted, across all projects, soonest first. */
export function dueReports(projects: Opportunity[], today: Date = new Date()): DueReport[] {
  return projects
    .flatMap((project) =>
      reportRowsFor(project.reporting)
        .filter((row) => row.dueDate && !row.submittedDate)
        .map((row) => ({
          projectId: project.id,
          projectName: project.opportunityName || project.client || "Untitled project",
          rowId: row.id,
          reportType: row.reportType,
          period: `${project.reporting?.frequency ?? ""}, ${new Date(`${row.dueDate}T00:00:00`).toLocaleDateString("en-ZA", { month: "short", year: "numeric" })}`,
          dueDate: row.dueDate,
          state: reportState(row, today),
        }))
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** The schedule with one report marked as submitted on the given date. */
export function withSubmission(
  reporting: NonNullable<Opportunity["reporting"]>,
  rowId: string,
  submittedDate: string
): NonNullable<Opportunity["reporting"]> {
  const rows = reportRowsFor(reporting).map((row) =>
    row.id === rowId ? { ...row, submittedDate, onTime: undefined } : row
  );
  return {
    ...reporting,
    rows,
    dueDates: rows.map((row) => row.dueDate),
    submissions: rows
      .filter((row) => Boolean(row.submittedDate))
      .map((row) => ({ dueDate: row.dueDate, submittedDate: row.submittedDate })),
  };
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

export interface ClientGroup {
  client: string;
  projects: Opportunity[];
}

/** Projects grouped under their client, matched without regard to case. */
export function groupProjectsByClient(projects: Opportunity[]): ClientGroup[] {
  const groups = new Map<string, ClientGroup>();
  for (const project of projects) {
    const client = project.client.trim();
    if (!client) continue;
    const key = client.toLowerCase();
    const group = groups.get(key) ?? { client, projects: [] };
    group.projects.push(project);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.client.localeCompare(b.client));
}
