/**
 * CSV column definitions for the five Marketing registers.
 *
 * These live beside the register types and seed on purpose: a column is part of
 * the register's contract, not a detail of the import screen. The wizard reads
 * this definition, the export writes it, and the template is generated from it,
 * so a new field cannot appear in one place and be missing from another.
 */
import type {
  CampaignRecord,
  EnquiryRecord,
  LeadSourceRecord,
  MarketingConfig,
  PartnershipRecord,
  WebsiteActivityRecord,
} from "../types/marketing";
import { coerceCsvRow, type CsvIssue, type CsvRegisterSpec } from "./csvRegister";
import { normaliseCell, plausibleCell } from "./marketingValidation";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const negative = (value: unknown) => typeof value === "number" && value < 0;

function rejected(issues: CsvIssue[]) {
  return { issues };
}

export function enquiryCsvSpec(config: MarketingConfig): CsvRegisterSpec<EnquiryRecord> {
  const fields = [
    { key: "firstName", label: "First name", aliases: ["Name", "Given name"] },
    { key: "surname", label: "Surname", aliases: ["Last name", "Family name"] },
    { key: "cell", label: "Cell", aliases: ["Cell number", "Phone", "Mobile", "Telephone"] },
    { key: "email", label: "Email", aliases: ["Email address"] },
    { key: "channel", label: "Channel", aliases: ["Source", "Enquiry source"], required: true, values: config.enquiryChannels, example: config.enquiryChannels[0] ?? "Website form" },
    { key: "dateReceived", label: "Date received", aliases: ["Date", "Received"], required: true, type: "date" as const, example: "2026-09-01" },
    { key: "programmeInterest", label: "Programme interest", aliases: ["Programme", "Interest"], required: true, values: config.programmes, example: config.programmes[0] ?? "Learnership" },
    { key: "courseOfInterest", label: "Course of interest", aliases: ["Course"] },
    { key: "province", label: "Province", aliases: ["Region"], values: config.provinces, example: config.provinces[0] ?? "Gauteng" },
    { key: "contactVerified", label: "Contact verified", aliases: ["Verified"], type: "boolean" as const, example: "Yes" },
    { key: "status", label: "Status", values: config.enquiryStatuses, example: config.enquiryStatuses[0] ?? "New" },
    { key: "outcome", label: "Outcome", values: config.enquiryOutcomes },
    { key: "outcomeDate", label: "Outcome date", type: "date" as const },
    { key: "handledBy", label: "Handled by", aliases: ["Owner"] },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "marketing-enquiries",
    label: "Enquiries / Leads",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      const cell = typeof data.cell === "string" ? data.cell.trim() : "";
      const email = typeof data.email === "string" ? data.email.trim() : "";
      if (cell && !plausibleCell(cell)) issues.push({ field: "Cell", message: "Use 0XXXXXXXXX or +27XXXXXXXXX" });
      if (email && !EMAIL.test(email)) issues.push({ field: "Email", message: "Email address is not valid" });
      if (data.outcome === "Enrolled" && data.contactVerified !== true) {
        issues.push({ field: "Contact verified", message: "An enrolled enquiry must have verified contact details" });
      }
      if (data.outcome && !data.outcomeDate) {
        issues.push({ field: "Outcome date", message: "An outcome needs a date so it can be placed in a period" });
      }
      if (data.status === "Closed" && !data.outcome) {
        issues.push({ field: "Outcome", message: "A closed enquiry needs an outcome" });
      }
      if (data.dateReceived && data.outcomeDate && String(data.outcomeDate) < String(data.dateReceived)) {
        issues.push({ field: "Outcome date", message: "Outcome was recorded before the enquiry arrived" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          firstName: String(data.firstName ?? ""),
          surname: String(data.surname ?? ""),
          cell: cell ? normaliseCell(cell) : "",
          email,
          channel: (data.channel ?? "") as EnquiryRecord["channel"],
          dateReceived: String(data.dateReceived ?? ""),
          programmeInterest: String(data.programmeInterest ?? ""),
          courseOfInterest: String(data.courseOfInterest ?? ""),
          province: String(data.province ?? ""),
          contactVerified: data.contactVerified === true,
          status: ((data.status || config.enquiryStatuses[0] || "New") as EnquiryRecord["status"]),
          statusChanges: [],
          outcome: (data.outcome ?? "") as EnquiryRecord["outcome"],
          outcomeDate: String(data.outcomeDate ?? ""),
          handledBy: String(data.handledBy ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    duplicateKey: (record) => (record.cell ? normaliseCell(record.cell) : ""),
    duplicateField: "Cell",
    duplicateMessage: "Duplicate cell number",
    serialise(record) {
      return {
        firstName: record.firstName ?? "",
        surname: record.surname ?? "",
        cell: record.cell ?? "",
        email: record.email ?? "",
        channel: record.channel,
        dateReceived: record.dateReceived,
        programmeInterest: record.programmeInterest,
        courseOfInterest: record.courseOfInterest ?? "",
        province: record.province,
        contactVerified: record.contactVerified ? "Yes" : "No",
        status: record.status,
        outcome: record.outcome,
        outcomeDate: record.outcomeDate,
        handledBy: record.handledBy,
        notes: record.notes,
      };
    },
  };
}

export function campaignCsvSpec(config: MarketingConfig): CsvRegisterSpec<CampaignRecord> {
  const fields = [
    { key: "name", label: "Campaign name", aliases: ["Name", "Campaign"], required: true, example: "Spring open day" },
    { key: "channel", label: "Channel", required: true, values: config.campaignChannels, example: config.campaignChannels[0] ?? "Digital" },
    { key: "status", label: "Status", values: config.campaignStatuses, example: config.campaignStatuses[0] ?? "Planned" },
    { key: "startDate", label: "Start date", required: true, type: "date" as const, example: "2026-09-01" },
    { key: "endDate", label: "End date", type: "date" as const },
    { key: "budget", label: "Budget", type: "number" as const, example: "5000" },
    { key: "spend", label: "Spend", type: "number" as const },
    { key: "reach", label: "Reach", type: "number" as const },
    { key: "reachTarget", label: "Reach target", type: "number" as const },
    { key: "impressions", label: "Impressions", type: "number" as const },
    { key: "clicks", label: "Clicks", type: "number" as const },
    { key: "videoViews", label: "Video views", type: "number" as const },
    { key: "followersGained", label: "Followers gained", type: "number" as const },
    { key: "likes", label: "Likes", type: "number" as const },
    { key: "comments", label: "Comments", type: "number" as const },
    { key: "shares", label: "Shares", type: "number" as const },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "marketing-campaigns",
    label: "Campaigns",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      for (const key of ["budget", "spend", "reach", "reachTarget", "impressions", "clicks", "videoViews", "followersGained", "likes", "comments", "shares"]) {
        if (negative(data[key])) issues.push({ field: key, message: "Cannot be negative" });
      }
      if (typeof data.reachTarget === "number" && data.reachTarget <= 0) {
        issues.push({ field: "Reach target", message: "Reach target must be greater than zero" });
      }
      if (data.startDate && data.endDate && String(data.endDate) < String(data.startDate)) {
        issues.push({ field: "End date", message: "End date is before the start date" });
      }
      if (data.status === "Completed" && !data.endDate) {
        issues.push({ field: "End date", message: "A completed campaign needs an end date" });
      }
      if (data.status === "Active" && !data.endDate) {
        issues.push({ field: "End date", message: "An active campaign with no end date cannot record actual spend" });
      }
      if (typeof data.budget === "number" && typeof data.spend === "number" && data.spend > data.budget) {
        issues.push({ field: "Spend", message: "Spend exceeds the budget" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          name: String(data.name ?? ""),
          channel: (data.channel ?? "") as CampaignRecord["channel"],
          status: ((data.status || config.campaignStatuses[0] || "Planned") as CampaignRecord["status"]),
          startDate: String(data.startDate ?? ""),
          endDate: String(data.endDate ?? ""),
          budget: (data.budget as number | null) ?? null,
          spend: (data.spend as number | null) ?? null,
          reach: (data.reach as number | null) ?? null,
          reachTarget: (data.reachTarget as number | null) ?? null,
          impressions: (data.impressions as number | null) ?? null,
          clicks: (data.clicks as number | null) ?? null,
          videoViews: (data.videoViews as number | null) ?? null,
          followersGained: (data.followersGained as number | null) ?? null,
          likes: (data.likes as number | null) ?? null,
          comments: (data.comments as number | null) ?? null,
          shares: (data.shares as number | null) ?? null,
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        name: record.name,
        channel: record.channel,
        status: record.status,
        startDate: record.startDate,
        endDate: record.endDate,
        budget: record.budget,
        spend: record.spend,
        reach: record.reach,
        reachTarget: record.reachTarget ?? null,
        impressions: record.impressions ?? null,
        clicks: record.clicks ?? null,
        videoViews: record.videoViews ?? null,
        followersGained: record.followersGained ?? null,
        likes: record.likes ?? null,
        comments: record.comments ?? null,
        shares: record.shares ?? null,
        notes: record.notes,
      };
    },
  };
}

export function websiteCsvSpec(): CsvRegisterSpec<WebsiteActivityRecord> {
  const fields = [
    { key: "period", label: "Period", aliases: ["Month"], required: true, example: "2026-09" },
    { key: "startDate", label: "Start date", required: true, type: "date" as const, example: "2026-09-01" },
    { key: "endDate", label: "End date", required: true, type: "date" as const, example: "2026-09-30" },
    { key: "sessions", label: "Sessions", required: true, type: "number" as const, example: "3000" },
    { key: "uniqueVisitors", label: "Unique visitors", aliases: ["Visitors"], required: true, type: "number" as const, example: "2500" },
    { key: "enquiriesFromSite", label: "Enquiries from site", aliases: ["Enquiries"], required: true, type: "number" as const, example: "40" },
    { key: "conversions", label: "Conversions", required: true, type: "number" as const, example: "12" },
    { key: "topLandingPage", label: "Top landing page", aliases: ["Landing page"] },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "marketing-website",
    label: "Website Activity",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      for (const key of ["sessions", "uniqueVisitors", "enquiriesFromSite", "conversions"]) {
        if (negative(data[key])) issues.push({ field: key, message: "Cannot be negative" });
      }
      if (data.startDate && data.endDate && String(data.endDate) < String(data.startDate)) {
        issues.push({ field: "End date", message: "End date is before the start date" });
      }
      if (typeof data.sessions === "number" && typeof data.uniqueVisitors === "number" && data.uniqueVisitors > data.sessions) {
        issues.push({ field: "Unique visitors", message: "Unique visitors cannot exceed sessions" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          period: String(data.period ?? ""),
          startDate: String(data.startDate ?? ""),
          endDate: String(data.endDate ?? ""),
          sessions: (data.sessions as number | null) ?? null,
          uniqueVisitors: (data.uniqueVisitors as number | null) ?? null,
          enquiriesFromSite: (data.enquiriesFromSite as number | null) ?? null,
          conversions: (data.conversions as number | null) ?? null,
          topLandingPage: String(data.topLandingPage ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        period: record.period,
        startDate: record.startDate,
        endDate: record.endDate,
        sessions: record.sessions,
        uniqueVisitors: record.uniqueVisitors,
        enquiriesFromSite: record.enquiriesFromSite,
        conversions: record.conversions,
        topLandingPage: record.topLandingPage,
        notes: record.notes,
      };
    },
  };
}

export function leadGenerationCsvSpec(config: MarketingConfig): CsvRegisterSpec<LeadSourceRecord> {
  const fields = [
    { key: "source", label: "Lead source", aliases: ["Source"], required: true, values: config.leadSources, example: config.leadSources[0] ?? "Website" },
    { key: "period", label: "Period", required: true, example: "2026-09" },
    { key: "leadsGenerated", label: "Leads generated", aliases: ["Generated"], required: true, type: "number" as const, example: "40" },
    { key: "leadsQualified", label: "Leads qualified", aliases: ["Qualified"], type: "number" as const, example: "25" },
    { key: "leadsConverted", label: "Leads converted", aliases: ["Converted"], type: "number" as const, example: "10" },
    { key: "spend", label: "Spend", type: "number" as const },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "marketing-leads",
    label: "Lead Generation",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      for (const key of ["leadsGenerated", "leadsQualified", "leadsConverted", "spend"]) {
        if (negative(data[key])) issues.push({ field: key, message: "Cannot be negative" });
      }
      if (
        typeof data.leadsGenerated === "number" &&
        typeof data.leadsConverted === "number" &&
        data.leadsConverted > data.leadsGenerated
      ) {
        issues.push({ field: "Leads converted", message: "Converted cannot exceed generated" });
      }
      if (
        typeof data.leadsGenerated === "number" &&
        typeof data.leadsQualified === "number" &&
        data.leadsQualified > data.leadsGenerated
      ) {
        issues.push({ field: "Leads qualified", message: "Qualified cannot exceed generated" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          source: (data.source ?? "") as LeadSourceRecord["source"],
          period: String(data.period ?? ""),
          leadsGenerated: (data.leadsGenerated as number | null) ?? null,
          leadsQualified: (data.leadsQualified as number | null) ?? null,
          leadsConverted: (data.leadsConverted as number | null) ?? null,
          spend: (data.spend as number | null) ?? null,
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        source: record.source,
        period: record.period,
        leadsGenerated: record.leadsGenerated,
        leadsQualified: record.leadsQualified,
        leadsConverted: record.leadsConverted,
        spend: record.spend,
        notes: record.notes,
      };
    },
  };
}

export function partnershipCsvSpec(config: MarketingConfig): CsvRegisterSpec<PartnershipRecord> {
  const fields = [
    { key: "partner", label: "Partner", aliases: ["Partner name", "Organisation"], required: true, example: "Agri SA" },
    { key: "type", label: "Type", required: true, values: config.partnershipTypes, example: config.partnershipTypes[0] ?? "Referral" },
    { key: "status", label: "Status", required: true, values: config.partnershipStatuses, example: config.partnershipStatuses[0] ?? "Prospect" },
    { key: "startDate", label: "Start date", required: true, type: "date" as const, example: "2026-09-01" },
    { key: "endDate", label: "End date", type: "date" as const },
    { key: "contribution", label: "Contribution", values: config.partnershipContributions, example: config.partnershipContributions[0] ?? "Cash" },
    { key: "value", label: "Value", type: "number" as const },
    { key: "contactPerson", label: "Contact person", aliases: ["Contact"] },
    { key: "notes", label: "Notes" },
  ];
  return {
    id: "marketing-partnerships",
    label: "Partnerships",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (negative(data.value)) issues.push({ field: "Value", message: "Cannot be negative" });
      if (data.startDate && data.endDate && String(data.endDate) < String(data.startDate)) {
        issues.push({ field: "End date", message: "End date is before the start date" });
      }
      if (issues.length > 0) return rejected(issues);
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          partner: String(data.partner ?? ""),
          type: (data.type ?? "") as PartnershipRecord["type"],
          status: (data.status ?? "") as PartnershipRecord["status"],
          startDate: String(data.startDate ?? ""),
          endDate: String(data.endDate ?? ""),
          contribution: (data.contribution ?? "") as PartnershipRecord["contribution"],
          value: (data.value as number | null) ?? null,
          contactPerson: String(data.contactPerson ?? ""),
          notes: String(data.notes ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        partner: record.partner,
        type: record.type,
        status: record.status,
        startDate: record.startDate,
        endDate: record.endDate,
        contribution: record.contribution,
        value: record.value,
        contactPerson: record.contactPerson,
        notes: record.notes,
      };
    },
  };
}
