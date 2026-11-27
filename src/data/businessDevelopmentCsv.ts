/**
 * CSV column definitions for the Business Development registers.
 *
 * Same contract as the Marketing definitions: the column list is part of the
 * register, the wizard maps to it, the export writes it, and the template is
 * generated from it.
 */
import type {
  BdConfig,
  Lead,
  NewBusiness,
  Opportunity,
  Proposal,
} from "../types/businessDevelopment";
import { coerceCsvRow, type CsvIssue, type CsvRegisterSpec } from "./csvRegister";

const negative = (value: unknown) => typeof value === "number" && value < 0;

function rejected(issues: CsvIssue[]) {
  return { issues };
}

export function leadCsvSpec(config: BdConfig): CsvRegisterSpec<Lead> {
  const fields = [
    { key: "dateReceived", label: "Date received", aliases: ["Date"], required: true, type: "date" as const, example: "2026-09-01" },
    { key: "organisation", label: "Organisation", aliases: ["Company", "Client"], required: true, example: "Agri SA" },
    { key: "contact", label: "Contact", aliases: ["Contact person"], example: "Zamo Shongwe" },
    { key: "source", label: "Source", required: true, values: config.leadSources, example: config.leadSources[0] ?? "Direct enquiry" },
    { key: "estimatedValue", label: "Estimated value", aliases: ["Value"], type: "number" as const, example: "50000" },
    { key: "owner", label: "Owner", example: "Zamo Shongwe" },
    { key: "status", label: "Status", values: config.leadStatuses, example: config.leadStatuses[0] ?? "New" },
    { key: "nextAction", label: "Next action", values: config.nextActions },
    { key: "nextActionDate", label: "Next action date", type: "date" as const },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "bd-leads",
    label: "BD Leads",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (negative(data.estimatedValue)) issues.push({ field: "Estimated value", message: "Cannot be negative" });
      if (data.nextActionDate && data.dateReceived && String(data.nextActionDate) < String(data.dateReceived)) {
        issues.push({ field: "Next action date", message: "Next action is dated before the lead arrived" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          dateReceived: String(data.dateReceived ?? ""),
          organisation: String(data.organisation ?? ""),
          contact: String(data.contact ?? ""),
          source: (data.source ?? "") as Lead["source"],
          estimatedValue: (data.estimatedValue as number | null) ?? null,
          owner: String(data.owner ?? ""),
          status: String(data.status || config.leadStatuses[0] || "New"),
          statusChanges: [],
          nextAction: String(data.nextAction ?? ""),
          nextActionDate: String(data.nextActionDate ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        dateReceived: record.dateReceived,
        organisation: record.organisation,
        contact: record.contact,
        source: record.source,
        estimatedValue: record.estimatedValue ?? null,
        owner: record.owner,
        status: record.status,
        nextAction: record.nextAction ?? "",
        nextActionDate: record.nextActionDate ?? "",
        notes: record.notes ?? "",
      };
    },
  };
}

export function opportunityCsvSpec(config: BdConfig): CsvRegisterSpec<Opportunity> {
  const fields = [
    { key: "opportunityName", label: "Project name", aliases: ["Opportunity", "Name"], required: true, example: "Farmer training rollout" },
    { key: "client", label: "Client", aliases: ["Organisation"], required: true, example: "Agri SA" },
    { key: "contact", label: "Contact" },
    { key: "dateCreated", label: "Date created", type: "date" as const, required: true, example: "2026-09-01" },
    { key: "source", label: "Source", values: config.leadSources },
    { key: "opportunityType", label: "Opportunity type", values: config.opportunityTypes, example: config.opportunityTypes[0] ?? "New business" },
    { key: "estimatedValue", label: "Project value", aliases: ["Value"], type: "number" as const, example: "150000" },
    { key: "stage", label: "Stage", required: true, values: config.opportunityStages, example: config.opportunityStages[0] ?? "Awaiting funding" },
    { key: "projectStatus", label: "Project status", values: config.projectStatuses, example: config.projectStatuses[0] ?? "Parked" },
    { key: "expectedCloseDate", label: "Expected close date", type: "date" as const },
    { key: "owner", label: "Owner", required: true },
    { key: "nextAction", label: "Next action" },
    { key: "nextActionDate", label: "Next action date", type: "date" as const },
    { key: "closeOutDate", label: "Close-out date", type: "date" as const },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "bd-projects",
    label: "Active Projects",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (negative(data.estimatedValue)) issues.push({ field: "Project value", message: "Cannot be negative" });
      if (data.stage !== "Project close-out" && data.estimatedValue === null) {
        issues.push({ field: "Project value", message: "An open project needs a value" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          opportunityName: String(data.opportunityName ?? ""),
          client: String(data.client ?? ""),
          contact: String(data.contact ?? ""),
          dateCreated: String(data.dateCreated ?? ""),
          source: (data.source || undefined) as Opportunity["source"],
          opportunityType: String(data.opportunityType ?? ""),
          estimatedValue: (data.estimatedValue as number | null) ?? null,
          valueHistory: [],
          stage: (data.stage ?? "Awaiting funding") as Opportunity["stage"],
          projectStatus: String(data.projectStatus ?? "Parked"),
          statusChanges: [],
          projectStatusChanges: [],
          expectedCloseDate: String(data.expectedCloseDate ?? ""),
          owner: String(data.owner ?? ""),
          reporting: { frequency: config.reportingFrequency, dueDates: [], submissions: [], rows: [] },
          nextAction: String(data.nextAction ?? ""),
          nextActionDate: String(data.nextActionDate ?? ""),
          notes: String(data.notes ?? ""),
          closeOutDate: String(data.closeOutDate ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        opportunityName: record.opportunityName,
        client: record.client,
        contact: record.contact ?? "",
        dateCreated: record.dateCreated,
        source: record.source ?? "",
        opportunityType: record.opportunityType ?? "",
        estimatedValue: record.estimatedValue,
        stage: record.stage,
        projectStatus: record.projectStatus ?? "",
        expectedCloseDate: record.expectedCloseDate ?? "",
        owner: record.owner,
        nextAction: record.nextAction ?? "",
        nextActionDate: record.nextActionDate ?? "",
        closeOutDate: record.closeOutDate ?? "",
        notes: record.notes ?? "",
      };
    },
  };
}

export function proposalCsvSpec(config: BdConfig): CsvRegisterSpec<Proposal> {
  const fields = [
    { key: "client", label: "Client", aliases: ["Organisation"], required: true, example: "Agri SA" },
    { key: "opportunityId", label: "Opportunity id", aliases: ["Opportunity"] },
    { key: "dateSubmitted", label: "Date submitted", type: "date" as const, required: true, example: "2026-09-01" },
    { key: "proposalValue", label: "Proposal value", aliases: ["Value"], type: "number" as const, example: "150000" },
    { key: "expectedDecisionDate", label: "Expected decision date", type: "date" as const },
    { key: "owner", label: "Owner" },
    { key: "status", label: "Status", values: config.proposalStatuses, example: config.proposalStatuses[0] ?? "Draft" },
    { key: "whatWasWon", label: "What was won" },
    { key: "lostReason", label: "Lost reason" },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "bd-proposals",
    label: "Proposals",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (negative(data.proposalValue)) issues.push({ field: "Proposal value", message: "Cannot be negative" });
      if (issues.length > 0) return rejected(issues);
      const status = (data.status || config.proposalStatuses[0] || "Draft") as Proposal["status"];
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          client: String(data.client ?? ""),
          opportunityId: String(data.opportunityId ?? ""),
          dateSubmitted: String(data.dateSubmitted ?? ""),
          proposalValue: (data.proposalValue as number | null) ?? null,
          expectedDecisionDate: String(data.expectedDecisionDate ?? ""),
          owner: String(data.owner ?? ""),
          status,
          statusChanges: [],
          won: status === "Won" ? true : status === "Lost" ? false : null,
          whatWasWon: String(data.whatWasWon ?? ""),
          lostReason: String(data.lostReason ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        client: record.client,
        opportunityId: record.opportunityId ?? "",
        dateSubmitted: record.dateSubmitted,
        proposalValue: record.proposalValue,
        expectedDecisionDate: record.expectedDecisionDate ?? "",
        owner: record.owner,
        status: record.status,
        whatWasWon: record.whatWasWon ?? "",
        lostReason: record.lostReason ?? "",
        notes: record.notes ?? "",
      };
    },
  };
}

export function newBusinessCsvSpec(config: BdConfig): CsvRegisterSpec<NewBusiness> {
  const fields = [
    { key: "client", label: "Client", required: true, example: "Agri SA" },
    { key: "opportunityId", label: "Opportunity id" },
    { key: "proposalId", label: "Proposal id" },
    { key: "businessService", label: "Business service" },
    { key: "awardDate", label: "Award date", type: "date" as const, required: true, example: "2026-09-01" },
    { key: "contractStartDate", label: "Contract start date", type: "date" as const },
    { key: "wonValue", label: "Won value", aliases: ["Value"], type: "number" as const, required: true, example: "150000" },
    { key: "owner", label: "Owner", required: true },
    { key: "businessCategory", label: "Business category", values: config.businessCategories },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "bd-new-business",
    label: "New Business",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (negative(data.wonValue)) issues.push({ field: "Won value", message: "Cannot be negative" });
      if (data.contractStartDate && data.awardDate && String(data.contractStartDate) < String(data.awardDate)) {
        issues.push({ field: "Contract start date", message: "Contract starts before the award date" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          client: String(data.client ?? ""),
          opportunityId: String(data.opportunityId ?? ""),
          proposalId: String(data.proposalId ?? ""),
          businessService: String(data.businessService ?? ""),
          awardDate: String(data.awardDate ?? ""),
          contractStartDate: String(data.contractStartDate ?? ""),
          wonValue: (data.wonValue as number | null) ?? null,
          owner: String(data.owner ?? ""),
          businessCategory: String(data.businessCategory ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        client: record.client,
        opportunityId: record.opportunityId ?? "",
        proposalId: record.proposalId ?? "",
        businessService: record.businessService ?? "",
        awardDate: record.awardDate,
        contractStartDate: record.contractStartDate ?? "",
        wonValue: record.wonValue,
        owner: record.owner,
        businessCategory: record.businessCategory ?? "",
        notes: record.notes ?? "",
      };
    },
  };
}
