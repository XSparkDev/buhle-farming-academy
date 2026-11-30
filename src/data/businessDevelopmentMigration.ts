/**
 * Brings a draft saved with the old four steps into the two that remain.
 *
 * A proposal becomes a lead with status Proposal and a stage. A new business
 * row becomes a Converted lead with an Active Project, and its category and
 * award date move onto that project. Nothing is dropped, and running it on a
 * draft that is already in the new shape changes nothing.
 */
import type { BdReport, BdSectionEnvelope, Lead, Opportunity } from "../types/businessDevelopment";
import { blankLead, blankOpportunity } from "./businessDevelopmentSeed";

interface LegacyProposal {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  client: string;
  dateSubmitted: string;
  proposalValue: number | null;
  expectedDecisionDate?: string;
  owner: string;
  status: string;
  statusChanges?: { from: string; to: string; at: string; by: string }[];
  whatWasWon?: string;
  lostReason?: string;
  notes?: string;
}

interface LegacyNewBusiness {
  id: string;
  createdAt?: string;
  client: string;
  proposalId?: string;
  businessService?: string;
  awardDate: string;
  wonValue: number | null;
  owner: string;
  businessCategory?: string;
  notes?: string;
}

type LegacyOpportunity = Opportunity & { proposalId?: string };

export type LegacyBdReport = BdReport & {
  proposals?: BdSectionEnvelope & { proposals: LegacyProposal[] };
  newBusiness?: BdSectionEnvelope & { newBusiness: LegacyNewBusiness[] };
};

const STAGES: Record<string, string> = {
  Draft: "Drafted",
  Submitted: "Submitted",
  "Under Review": "Under review",
  Negotiation: "Negotiation",
  Won: "Won",
  Lost: "Lost",
  Withdrawn: "Lost",
};

const stageFor = (status: string) => STAGES[status] ?? "Not set";
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A manager's own words are kept; generated text is rewritten from the rows. */
function joinCommentary(target: BdSectionEnvelope, source: BdSectionEnvelope | undefined): string {
  const extra = source && !source.commentaryGenerated ? source.commentary.trim() : "";
  if (!extra) return target.commentary;
  const own = target.commentaryGenerated ? "" : target.commentary.trim();
  return own ? `${own}\n${extra}` : extra;
}

/** Gives older contacts an id and a time of 00:00. */
function migrateContacts(report: BdReport): BdReport {
  const incomplete = (project: Opportunity) => (project.contacts ?? []).some((c) => !c.id || !c.time);
  if (!report.opportunities.opportunities.some(incomplete)) return report;
  return {
    ...report,
    opportunities: {
      ...report.opportunities,
      opportunities: report.opportunities.opportunities.map((project) =>
        incomplete(project)
          ? {
              ...project,
              contacts: (project.contacts ?? []).map((contact, i) => ({
                ...contact,
                id: contact.id ?? `${project.id}-contact-${i}`,
                time: contact.time ?? "00:00",
              })),
            }
          : project
      ),
    },
  };
}

export function migrateBdReport(input: BdReport): BdReport {
  return migrateContacts(migrateRegisters(input));
}

function migrateRegisters(input: BdReport): BdReport {
  const legacy = input as LegacyBdReport;
  if (!legacy.proposals && !legacy.newBusiness) return input;

  const { proposals, newBusiness, sectionStates: _states, ...report } = legacy;
  const leads: Lead[] = [...report.leads.leads];
  let projects: LegacyOpportunity[] = [...report.opportunities.opportunities];
  const leadForProposal = new Map<string, Lead>();

  for (const proposal of proposals?.proposals ?? []) {
    const lead: Lead = {
      ...blankLead(),
      id: `bd-lead-from-proposal-${proposal.id}`,
      createdAt: proposal.createdAt,
      updatedAt: proposal.updatedAt,
      dateReceived: proposal.dateSubmitted,
      organisation: proposal.client,
      source: "Other",
      estimatedValue: proposal.proposalValue,
      owner: proposal.owner,
      status: "Proposal",
      proposalStage: stageFor(proposal.status),
      proposalStageChanges: (proposal.statusChanges ?? []).map((c) => ({ ...c, from: stageFor(c.from), to: stageFor(c.to) })),
      proposalValue: proposal.proposalValue,
      proposalDateSubmitted: proposal.dateSubmitted,
      expectedDecisionDate: proposal.expectedDecisionDate ?? "",
      whatWasWon: proposal.whatWasWon ?? "",
      lostReason: proposal.lostReason ?? (proposal.status === "Withdrawn" ? "Withdrawn" : ""),
      notes: proposal.notes ?? "",
    };
    leads.push(lead);
    leadForProposal.set(proposal.id, lead);
  }

  const link = (lead: Lead, project: LegacyOpportunity, extra: Partial<Opportunity>) => {
    lead.status = "Converted";
    projects = projects.map((p) => (p.id === project.id ? { ...p, ...extra, sourceLeadId: lead.id } : p));
  };

  for (const win of newBusiness?.newBusiness ?? []) {
    let lead = win.proposalId ? leadForProposal.get(win.proposalId) : undefined;
    if (!lead) {
      lead = {
        ...blankLead(),
        id: `bd-lead-from-win-${win.id}`,
        createdAt: win.createdAt,
        dateReceived: win.awardDate,
        organisation: win.client,
        source: "Other",
        estimatedValue: win.wonValue,
        owner: win.owner,
        notes: win.notes ?? "",
      };
      leads.push(lead);
    }
    lead.status = "Converted";
    if (lead.proposalStage) lead.proposalStage = "Won";
    const moved: Partial<Opportunity> = { awardDate: win.awardDate, businessCategory: win.businessCategory ?? "" };
    const existing = projects.find(
      (p) =>
        !p.sourceLeadId &&
        ((Boolean(win.proposalId) && p.proposalId === win.proposalId) ||
          (same(p.client, win.client) && p.estimatedValue === win.wonValue))
    );
    if (existing) link(lead, existing, moved);
    else {
      projects.push({
        ...blankOpportunity(),
        ...moved,
        id: `bd-project-from-${lead.id}`,
        createdAt: win.createdAt,
        opportunityName: win.businessService || win.client,
        client: win.client,
        estimatedValue: win.wonValue,
        valueHistory: win.wonValue === null ? [] : [{ date: win.awardDate, value: win.wonValue, changedBy: win.owner }],
        stage: "Implementation",
        dateCreated: win.awardDate,
        owner: win.owner,
        sourceLeadId: lead.id,
      });
    }
  }

  // A project carried from a proposal whose new business row was since removed.
  for (const project of projects.filter((p) => p.proposalId && !p.sourceLeadId)) {
    const lead = leadForProposal.get(project.proposalId as string);
    if (lead) link(lead, project, { awardDate: project.dateCreated });
  }

  const addedLeads = leads.length > report.leads.leads.length;
  const addedProjects = projects.length > report.opportunities.opportunities.length;
  return {
    ...report,
    leads: {
      ...report.leads,
      leads,
      notApplicable: addedLeads ? false : report.leads.notApplicable,
      commentary: joinCommentary(report.leads, proposals),
    },
    opportunities: {
      ...report.opportunities,
      opportunities: projects.map(({ proposalId: _proposalId, ...project }) => project),
      notApplicable: addedProjects ? false : report.opportunities.notApplicable,
      commentary: joinCommentary(report.opportunities, newBusiness),
    },
  };
}
