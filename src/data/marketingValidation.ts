import { inPeriod } from "./marketingPeriod";
import {
  MARKETING_SECTION_KEYS,
  MARKETING_SECTION_LABELS,
  type EnquiryChannel,
  type EnquiryOutcome,
  type EnquiryStatus,
  type MarketingConfig,
  type MarketingReport,
  type MarketingSectionKey,
  type PartnershipStatus,
  type PartnershipType,
} from "../types/marketing";

/**
 * ============================================================================
 * Marketing submission validation.
 * ============================================================================
 *
 * The governing rule is the same one HR, Finance, Operations and Commercial
 * Farming apply: a Marketing submission either carries what the configured rules
 * require, or it is refused with a precise list naming the section and the field.
 *
 * Marketing's conflicts are almost all BETWEEN registers, because the five
 * registers describe the same month from different angles:
 *
 *  - A conversion rate that would exceed 100%, because converted leads exceed
 *    generated leads, or an enquiry marked Enrolled but never verified.
 *
 *  - Enquiries converted without a recorded outcome, or an outcome recorded
 *    without the date it was recorded, which makes the period the conversion
 *    belongs to unknowable.
 *
 *  - Website enquiries that the enquiry register does not contain. The site
 *    analytics and the enquiry log are two descriptions of the same month; if
 *    they disagree the gap is caught before either figure is trusted.
 *
 *  - Leads converted that do not exist, and campaigns whose spend is recorded
 *    but which produced nothing attributable.
 *
 *  - A partnership marked Active with an end date already in the past, which
 *    reads as a live relationship when the paperwork says otherwise.
 *
 *  - A campaign with an end date before its start date.
 *
 * Only missing figures, unusable cell numbers and the like stop a save. Checks
 * that need judgement, including a row dated outside the month, are notes.
 *
 * Required fields are deliberately limited to what a calculation actually
 * consumes. Requiring a campaign reference that nothing reads would train
 * managers to type junk to get past the gate.
 */

export interface MarketingValidationIssue {
  section: MarketingSectionKey;
  field: string;
  message: string;
  kind?: "missing" | "inconsistent";
  /** Worth a look, but it never stops a record being saved or submitted. */
  severity?: "note";
}

export interface MarketingSectionValidation {
  state: "complete" | "incomplete" | "not_applicable";
  issues: MarketingValidationIssue[];
  notes: MarketingValidationIssue[];
}

export interface MarketingValidationResult {
  valid: boolean;
  issues: MarketingValidationIssue[];
  notes: MarketingValidationIssue[];
  bySection: Record<MarketingSectionKey, MarketingSectionValidation>;
}

export interface ValidateMarketingOptions {
  config: MarketingConfig;
  today?: Date;
}

function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || String(value).trim() === "";
}

function isNegative(value: number | null | undefined): boolean {
  return typeof value === "number" && value < 0;
}

function missing(section: MarketingSectionKey, field: string): MarketingValidationIssue {
  return { section, field, message: `${field} is required`, kind: "missing" };
}

function inconsistent(section: MarketingSectionKey, field: string, message: string): MarketingValidationIssue {
  return { section, field, message, kind: "inconsistent" };
}

/** A gentle note, named after the record it is about. */
function note(section: MarketingSectionKey, field: string, message: string): MarketingValidationIssue {
  return { section, field, message, kind: "inconsistent", severity: "note" };
}

/** "25 November 2026". */
const longDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/**
 * The approved vocabulary has drifted from the record. Named rather than
 * silently accepted, because an outcome that exists only in this submission
 * cannot be aggregated against the same category next month - and an unapproved
 * outcome is especially dangerous here, because the conversion rate is derived
 * from which outcomes count as conversions.
 */
function notApproved(section: MarketingSectionKey, field: string, value: string): MarketingValidationIssue {
  return {
    section,
    field,
    message: `"${value}" is not an approved ${field.toLowerCase()} - add it in Administration or correct the record`,
    kind: "inconsistent",
  };
}

// ---------------------------------------------------------------------------
// Enquiries
// ---------------------------------------------------------------------------

/** Normalise a South African cell number to +27... where possible. */
export function normaliseCell(raw: string): string {
  const digits = raw.replace(/[\s()-]/g, "");
  if (/^0\d{9}$/.test(digits)) return `+27${digits.slice(1)}`;
  if (/^\+27\d{9}$/.test(digits)) return digits;
  return raw.trim();
}

export function plausibleCell(raw: string): boolean {
  return /^(\+27\d{9}|0\d{9})$/.test(raw.replace(/[\s()-]/g, ""));
}

function validateEnquiries(report: MarketingReport, options: ValidateMarketingOptions): MarketingValidationIssue[] {
  const issues: MarketingValidationIssue[] = [];
  const { enquiryChannels, enquiryOutcomes, enquiryStatuses, programmes, courses, provinces } = options.config;
  const today = options.today ?? new Date();

  // First record seen for each cell number, so a second one can name it.
  const cells = new Map<string, string>();

  report.enquiries.records.forEach((r, i) => {
    const n = i + 1;
    if (isBlank(r.firstName ?? "")) issues.push(missing("enquiries", `Enquiry ${n} - First name`));
    if (isBlank(r.surname ?? "")) issues.push(missing("enquiries", `Enquiry ${n} - Surname`));
    if (isBlank(r.cell ?? "")) issues.push(missing("enquiries", `Enquiry ${n} - Cell number`));
    else if (!plausibleCell(r.cell ?? "")) {
      issues.push(inconsistent("enquiries", `Enquiry ${n} - Cell number`, "Use 0XXXXXXXXX or +27XXXXXXXXX"));
    } else {
      const cell = normaliseCell(r.cell ?? "");
      const other = cells.get(cell);
      if (other) {
        issues.push(inconsistent("enquiries", `Enquiry ${n} - Cell number`, `Duplicate cell number: already used by ${other}`));
      } else {
        cells.set(cell, [r.firstName, r.surname].filter(Boolean).join(" ") || `enquiry ${n}`);
      }
    }
    if (!isBlank(r.email ?? "") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email ?? "")) {
      issues.push(note("enquiries", [r.firstName, r.surname].filter(Boolean).join(" ") || `Enquiry ${n}`, "The email address does not look right."));
    }
    if (isBlank(r.channel)) issues.push(missing("enquiries", `Enquiry ${n} - Channel`));
    else if (enquiryChannels.length > 0 && !enquiryChannels.includes(r.channel as EnquiryChannel)) {
      issues.push(notApproved("enquiries", `Enquiry ${n} - Channel`, r.channel));
    }

    if (isBlank(r.dateReceived)) issues.push(missing("enquiries", `Enquiry ${n} - Date received`));
    else if (new Date(r.dateReceived).getTime() > today.getTime()) {
      issues.push(note("enquiries", [r.firstName, r.surname].filter(Boolean).join(" ") || `Enquiry ${n}`, "The date received is in the future."));
    }

    if (isBlank(r.programmeInterest)) issues.push(missing("enquiries", `Enquiry ${n} - Programme interest`));
    else if (programmes.length > 0 && !programmes.includes(r.programmeInterest)) {
      issues.push(notApproved("enquiries", `Enquiry ${n} - Programme interest`, r.programmeInterest));
    }

    const course = r.courseOfInterest ?? "";
    if (!isBlank(course) && !courses.includes(course)) {
      issues.push(notApproved("enquiries", `Enquiry ${n} - Course of interest`, course));
    }

    if (!isBlank(r.province) && provinces.length > 0 && !provinces.includes(r.province)) {
      issues.push(notApproved("enquiries", `Enquiry ${n} - Province`, r.province));
    }

    if (isBlank(r.status)) issues.push(missing("enquiries", `Enquiry ${n} - Status`));
    else if (enquiryStatuses.length > 0 && !enquiryStatuses.includes(r.status as EnquiryStatus)) {
      issues.push(notApproved("enquiries", `Enquiry ${n} - Status`, r.status));
    }

    // An outcome drives the conversion rate, so an unapproved one is a much
    // bigger problem here than an unapproved province.
    if (!isBlank(r.outcome) && enquiryOutcomes.length > 0 && !enquiryOutcomes.includes(r.outcome as EnquiryOutcome)) {
      issues.push(notApproved("enquiries", `Enquiry ${n} - Outcome`, r.outcome));
    }

    // An enquiry cannot become an enrolment if nobody ever confirmed how to reach
    // the person, so a conversion on an unverified contact is a contradiction.
    if (r.outcome === "Enrolled" && !r.contactVerified) {
      issues.push(note("enquiries", [r.firstName, r.surname].filter(Boolean).join(" ") || `Enquiry ${n}`, "Enrolled, but the contact details are not ticked as verified."));
    }

    // A recorded outcome with no date cannot be placed in a period.
    if (!isBlank(r.outcome) && isBlank(r.outcomeDate)) {
      issues.push(missing("enquiries", `Enquiry ${n} - Outcome date`));
    }
    if (!isBlank(r.outcomeDate) && new Date(r.outcomeDate).getTime() > today.getTime()) {
      issues.push(note("enquiries", [r.firstName, r.surname].filter(Boolean).join(" ") || `Enquiry ${n}`, "The outcome date is in the future."));
    }
    if (
      r.dateReceived &&
      r.outcomeDate &&
      new Date(r.outcomeDate).getTime() < new Date(r.dateReceived).getTime()
    ) {
      issues.push(
        inconsistent("enquiries", `Enquiry ${n} - Outcome date`, "Outcome was recorded before the enquiry arrived")
      );
    }

    // A closed enquiry with no outcome means the case was dropped rather than
    // resolved. Worth catching: it silently shrinks the denominator.
    if (r.status === "Closed" && isBlank(r.outcome)) {
      issues.push(note("enquiries", [r.firstName, r.surname].filter(Boolean).join(" ") || `Enquiry ${n}`, "Closed without an outcome."));
    }
  });

  return issues;
}

// ---------------------------------------------------------------------------
// Campaigns
// ---------------------------------------------------------------------------

function validateCampaigns(report: MarketingReport, options: ValidateMarketingOptions): MarketingValidationIssue[] {
  const issues: MarketingValidationIssue[] = [];
  const { campaignChannels, campaignStatuses } = options.config;
  const today = options.today ?? new Date();

  report.campaigns.records.forEach((r, i) => {
    const n = i + 1;
    if (isBlank(r.name)) issues.push(missing("campaigns", `Campaign ${n} - Name`));
    if (isBlank(r.channel)) issues.push(missing("campaigns", `Campaign ${n} - Channel`));
    else if (campaignChannels.length > 0 && !campaignChannels.includes(r.channel as never)) {
      issues.push(notApproved("campaigns", `Campaign ${n} - Channel`, r.channel));
    }
    if (isBlank(r.status)) issues.push(missing("campaigns", `Campaign ${n} - Status`));
    else if (campaignStatuses.length > 0 && !campaignStatuses.includes(r.status as never)) {
      issues.push(notApproved("campaigns", `Campaign ${n} - Status`, r.status));
    }

    if (isBlank(r.startDate)) issues.push(missing("campaigns", `Campaign ${n} - Start date`));
    if (isNegative(r.budget)) issues.push(inconsistent("campaigns", `Campaign ${n} - Budget`, "Budget cannot be negative"));
    if (isNegative(r.spend)) issues.push(inconsistent("campaigns", `Campaign ${n} - Spend`, "Spend cannot be negative"));
    if (isNegative(r.reach)) issues.push(inconsistent("campaigns", `Campaign ${n} - Reach`, "Reach cannot be negative"));
    if (isNegative(r.likes)) issues.push(inconsistent("campaigns", `Campaign ${n} - Likes`, "Likes cannot be negative"));
    if (isNegative(r.comments)) issues.push(inconsistent("campaigns", `Campaign ${n} - Comments`, "Comments cannot be negative"));
    if (isNegative(r.shares)) issues.push(inconsistent("campaigns", `Campaign ${n} - Shares`, "Shares cannot be negative"));
    for (const [label, value] of [
      ["Reach target", r.reachTarget],
      ["Impressions", r.impressions],
      ["Clicks", r.clicks],
      ["Video views", r.videoViews],
      ["Followers gained", r.followersGained],
    ] as const) {
      if (isNegative(value)) issues.push(inconsistent("campaigns", `Campaign ${n} - ${label}`, `${label} cannot be negative`));
    }
    if (r.reachTarget !== null && r.reachTarget !== undefined && r.reachTarget <= 0) {
      issues.push(inconsistent("campaigns", `Campaign ${n} - Reach target`, "Reach target must be greater than zero"));
    }

    if (r.startDate && r.endDate && new Date(r.endDate).getTime() < new Date(r.startDate).getTime()) {
      issues.push(inconsistent("campaigns", `Campaign ${n} - End date`, "End date is before the start date"));
    }
    if (r.startDate && new Date(r.startDate).getTime() > today.getTime()) {
      issues.push(note("campaigns", r.name || `Campaign ${n}`, "The start date is in the future."));
    }

    // "Completed" without an end date cannot be counted as delivered: there is
    // no date to say it was delivered by.
    if (r.status === "Completed" && isBlank(r.endDate)) {
      issues.push(note("campaigns", r.name || `Campaign ${n}`, "Completed, but there is no end date."));
    }
    // An active campaign has not finished, so recording its spend is a
    // commitment rather than an actual, and the two must not be confused.
    if (r.status === "Active" && isBlank(r.endDate)) {
      issues.push(note("campaigns", r.name || `Campaign ${n}`, "Active with no end date."));
    }
    if (r.budget !== null && r.spend !== null && r.spend > r.budget) {
      issues.push(note("campaigns", r.name || `Campaign ${n}`, `Spend is over budget by ${(r.spend - r.budget).toLocaleString("en-ZA")}.`));
    }
  });

  // Two campaigns with the same name make cost per enquiry unattributable.
  const names = new Map<string, number>();
  for (const r of report.campaigns.records) {
    const key = r.name.trim().toLowerCase();
    if (!key) continue;
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  report.campaigns.records.forEach((r) => {
    const key = r.name.trim().toLowerCase();
    if (key && (names.get(key) ?? 0) > 1) {
      issues.push(note("campaigns", r.name, "Two campaigns have this name."));
    }
  });

  return issues;
}

// ---------------------------------------------------------------------------
// Partnerships
// ---------------------------------------------------------------------------

function validatePartnerships(report: MarketingReport, options: ValidateMarketingOptions): MarketingValidationIssue[] {
  const issues: MarketingValidationIssue[] = [];
  const { partnershipTypes, partnershipStatuses, partnershipContributions } = options.config;
  const today = options.today ?? new Date();

  report.partnerships.records.forEach((r, i) => {
    const n = i + 1;
    if (isBlank(r.partner)) issues.push(missing("partnerships", `Partnership ${n} - Partner`));
    if (isBlank(r.type)) issues.push(missing("partnerships", `Partnership ${n} - Type`));
    else if (partnershipTypes.length > 0 && !partnershipTypes.includes(r.type as PartnershipType)) {
      issues.push(notApproved("partnerships", `Partnership ${n} - Type`, r.type));
    }
    if (isBlank(r.status)) issues.push(missing("partnerships", `Partnership ${n} - Status`));
    else if (partnershipStatuses.length > 0 && !partnershipStatuses.includes(r.status as PartnershipStatus)) {
      issues.push(notApproved("partnerships", `Partnership ${n} - Status`, r.status));
    }

    if (isBlank(r.startDate)) issues.push(missing("partnerships", `Partnership ${n} - Start date`));
    if (isNegative(r.value)) {
      issues.push(inconsistent("partnerships", `Partnership ${n} - Value`, "Value cannot be negative"));
    }
    if (!isBlank(r.contribution) && partnershipContributions.length > 0 && !partnershipContributions.includes(r.contribution as never)) {
      issues.push(notApproved("partnerships", `Partnership ${n} - Contribution`, r.contribution));
    }

    if (r.startDate && r.endDate && new Date(r.endDate).getTime() < new Date(r.startDate).getTime()) {
      issues.push(inconsistent("partnerships", `Partnership ${n} - End date`, "End date is before the start date"));
    }

    // A partnership marked Active past its own end date reads as a live
    // relationship when the paperwork says otherwise. This is the single most
    // misleading thing a partnership register can contain.
    if (r.status === "Active" && r.endDate && new Date(r.endDate).getTime() < today.getTime()) {
      issues.push(note("partnerships", r.partner || `Partnership ${n}`, `Still marked Active, but it ended on ${longDate(r.endDate)}.`));
    }

    // A cash contribution with no value recorded leaves the partnership value
    // figure quietly understated.
    if ((r.contribution === "Cash" || r.contribution === "Both") && r.value === null) {
      issues.push(note("partnerships", r.partner || `Partnership ${n}`, "Cash contribution with no value entered."));
    }

    // A live partnership nobody has a contact for is not a partnership anyone
    // can act on.
    if (r.status === "Active" && isBlank(r.contactPerson)) {
      issues.push(note("partnerships", r.partner || `Partnership ${n}`, "Active, with no contact person."));
    }
  });

  const partners = new Map<string, number>();
  for (const r of report.partnerships.records) {
    const key = r.partner.trim().toLowerCase();
    if (!key) continue;
    partners.set(key, (partners.get(key) ?? 0) + 1);
  }
  report.partnerships.records.forEach((r) => {
    const key = r.partner.trim().toLowerCase();
    if (key && (partners.get(key) ?? 0) > 1) {
      issues.push(note("partnerships", r.partner, "This partner is listed twice."));
    }
  });

  return issues;
}

// ---------------------------------------------------------------------------
// Website activity
// ---------------------------------------------------------------------------

export function validateWebsite(report: MarketingReport, options: ValidateMarketingOptions): MarketingValidationIssue[] {
  const issues: MarketingValidationIssue[] = [];
  const today = options.today ?? new Date();

  report.website.records.forEach((r, i) => {
    const n = i + 1;
    if (isBlank(r.period)) issues.push(missing("website", `Website ${n} - Period`));
    if (isBlank(r.startDate)) issues.push(missing("website", `Website ${n} - Start date`));
    if (isBlank(r.endDate)) issues.push(missing("website", `Website ${n} - End date`));

    for (const [key, label] of [
      ["sessions", "Sessions"],
      ["uniqueVisitors", "Unique visitors"],
      ["enquiriesFromSite", "Enquiries from site"],
      ["conversions", "Conversions"],
    ] as const) {
      if (r[key] === null) issues.push(missing("website", `Website ${n} - ${label}`));
      else if (isNegative(r[key])) {
        issues.push(inconsistent("website", `Website ${n} - ${label}`, `${label} cannot be negative`));
      }
    }

    if (r.startDate && r.endDate && new Date(r.endDate).getTime() < new Date(r.startDate).getTime()) {
      issues.push(inconsistent("website", `Website ${n} - End date`, "End date is before the start date"));
    }
    if (r.endDate && new Date(r.endDate).getTime() > today.getTime()) {
      issues.push(note("website", r.period || `Website ${n}`, "The end date is in the future."));
    }

    // More unique visitors than sessions is impossible: every unique visitor
    // generates at least one session.
    if (
      typeof r.sessions === "number" &&
      typeof r.uniqueVisitors === "number" &&
      r.uniqueVisitors > r.sessions
    ) {
      issues.push(note("website", r.period || `Website ${n}`, "There are more unique visitors than sessions, and every visitor needs at least one session."));
    }

    // More enquiries than conversions is possible and normal, but more site
    // enquiries than sessions means the enquiry register and the analytics tool
    // disagree, which is worth naming.
    if (
      typeof r.sessions === "number" &&
      typeof r.enquiriesFromSite === "number" &&
      r.sessions > 0 &&
      r.enquiriesFromSite > r.sessions
    ) {
      issues.push(note("website", r.period || `Website ${n}`, "There are more website enquiries than sessions."));
    }
  });

  const periods = new Map<string, number>();
  for (const r of report.website.records) {
    const key = r.period.trim().toLowerCase();
    if (!key) continue;
    periods.set(key, (periods.get(key) ?? 0) + 1);
  }
  report.website.records.forEach((r) => {
    const key = r.period.trim().toLowerCase();
    if (key && (periods.get(key) ?? 0) > 1) {
      issues.push(note("website", r.period, "This period is listed twice."));
    }
  });

  return issues;
}

// ---------------------------------------------------------------------------
// Cross-section
// ---------------------------------------------------------------------------

function validateCrossSection(report: MarketingReport): MarketingValidationIssue[] {
  const issues: MarketingValidationIssue[] = [];
  const month = report.reportingPeriod;

  /** A row from another month is kept, and left out of this month's KPIs. */
  const outside = (section: MarketingSectionKey, name: string, date: string) => {
    if (inPeriod(report, date)) return;
    issues.push(note(section, name, `Dated ${longDate(date)}, outside ${month}. Saved, but not counted in ${month}'s KPIs.`));
  };

  report.enquiries.records.forEach((r, i) =>
    outside("enquiries", [r.firstName, r.surname].filter(Boolean).join(" ") || `Enquiry ${i + 1}`, r.dateReceived)
  );
  report.campaigns.records.forEach((r, i) => outside("campaigns", r.name || `Campaign ${i + 1}`, r.startDate));
  report.website.records.forEach((r, i) => outside("website", r.period || `Website ${i + 1}`, r.startDate));
  // Partnerships are not checked: one that started months ago is still a
  // current relationship.

  // The website register and the enquiry register describe the same month.
  const siteClaimed = report.website.records.reduce((s, r) => s + (r.enquiriesFromSite ?? 0), 0);
  const registerHolds = report.enquiries.records.filter((r) => r.channel === "Website form").length;
  if (siteClaimed > registerHolds) {
    issues.push(
      note(
        "enquiries",
        "Website form",
        `The website figures show ${siteClaimed} enquiries, but this list has ${registerHolds} marked Website form.`
      )
    );
  }

  const enquiryText = report.enquiries.records.map((r) => `${r.notes} ${r.programmeInterest}`.toLowerCase());
  report.campaigns.records.forEach((r) => {
    if (r.spend === null || r.spend <= 0) return;
    const needle = r.name.trim().toLowerCase();
    if (!needle || enquiryText.length === 0 || enquiryText.some((t) => t.includes(needle))) return;
    issues.push(
      note("campaigns", r.name, "No enquiry mentions this campaign yet, so it has no cost per enquiry. Add its name to an enquiry's notes.")
    );
  });

  return issues;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const SECTION_VALIDATORS: Record<
  MarketingSectionKey,
  (report: MarketingReport, options: ValidateMarketingOptions) => MarketingValidationIssue[]
> = {
  enquiries: validateEnquiries,
  campaigns: validateCampaigns,
  partnerships: validatePartnerships,
  website: validateWebsite,
};

function isNotApplicable(report: MarketingReport, key: MarketingSectionKey): boolean {
  switch (key) {
    case "enquiries":
      return report.enquiries.notApplicable;
    case "campaigns":
      return report.campaigns.notApplicable;
    case "partnerships":
      return report.partnerships.notApplicable;
    case "website":
      return report.website.notApplicable;
  }
}

export function validateMarketingReport(
  report: MarketingReport,
  options: ValidateMarketingOptions
): MarketingValidationResult {
  const found = [
    ...MARKETING_SECTION_KEYS.flatMap((key) => SECTION_VALIDATORS[key](report, options)),
    ...validateCrossSection(report),
  ];

  const bySection = {} as Record<MarketingSectionKey, MarketingSectionValidation>;
  for (const key of MARKETING_SECTION_KEYS) {
    const mine = found.filter((issue) => issue.section === key);
    const issues = mine.filter((issue) => issue.severity !== "note");
    bySection[key] = {
      state: issues.length > 0 ? "incomplete" : isNotApplicable(report, key) ? "not_applicable" : "complete",
      issues,
      notes: mine.filter((issue) => issue.severity === "note"),
    };
  }

  const issues = Object.values(bySection).flatMap((s) => s.issues);
  return { valid: issues.length === 0, issues, notes: Object.values(bySection).flatMap((s) => s.notes), bySection };
}

/** Issues grouped by section, for the refusal panel. */
export function summariseMarketingIssues(
  issues: MarketingValidationIssue[]
): { section: MarketingSectionKey; label: string; lines: string[] }[] {
  const grouped = new Map<MarketingSectionKey, string[]>();
  for (const i of issues) {
    const list = grouped.get(i.section) ?? [];
    list.push(`${i.field} - ${i.message}`);
    grouped.set(i.section, list);
  }
  return [...grouped.entries()].map(([section, lines]) => ({
    section,
    label: MARKETING_SECTION_LABELS[section],
    lines,
  }));
}