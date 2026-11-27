// ============================================================================
// DEMO / SAMPLE DATA - NOT REAL BUHLE MARKETING PERFORMANCE.
// A pre-filled September 2026 draft, so the Marketing submission opens with
// rows that can be edited. Every name, number and figure here is made up.
// It is a DRAFT: nothing counts towards the KPIs until it is submitted.
// ============================================================================
import type { CampaignRecord, EnquiryRecord, MarketingReport, PartnershipRecord } from "../types/marketing";
import {
  blankCampaignRecord,
  blankEnquiryRecord,
  blankPartnershipRecord,
  blankWebsiteActivityRecord,
  createBlankMarketingReport,
} from "./marketingSeed";

export const MARKETING_DEMO_CYCLE_ID = "cyc-marketing-2026-09";

const at = (date: string) => `${date}T08:00:00.000Z`;

/** The status steps an enquiry went through, so response time can be shown. */
function history(received: string, status: string, contacted?: string) {
  const changes = [{ from: "", to: "New", at: at(received), by: "Zamo Shongwe" }];
  if (contacted) changes.push({ from: "New", to: "Contacted", at: at(contacted), by: "Zamo Shongwe" });
  if (contacted && status !== "Contacted") {
    changes.push({ from: "Contacted", to: status, at: at(contacted), by: "Zamo Shongwe" });
  }
  return changes;
}

type EnquirySeed = [
  first: string,
  surname: string,
  channel: EnquiryRecord["channel"],
  received: string,
  programme: string,
  province: string,
  status: EnquiryRecord["status"],
  contacted: string,
  outcome: EnquiryRecord["outcome"],
  notes: string,
];

const ENQUIRIES: EnquirySeed[] = [
  ["Lerato", "Mokoena", "Website form", "2026-09-02", "Student (Training)", "Mpumalanga", "Closed", "2026-09-03", "Enrolled", "Saw the Spring intake drive."],
  ["Sibusiso", "Dlamini", "WhatsApp", "2026-09-03", "Learnership", "Gauteng", "Follow-up", "2026-09-05", "", "Heard the Radio learnership spots."],
  ["Nomsa", "Khoza", "Website form", "2026-09-04", "Internship", "Limpopo", "Contacted", "2026-09-07", "", "Saw the Spring intake drive."],
  ["Thandeka", "Ncube", "Phone", "2026-09-07", "Farmer Support", "KwaZulu-Natal", "Closed", "2026-09-08", "Enrolled", "From the Schools outreach."],
  ["Kagiso", "Molefi", "Walk-in / Campus visit", "2026-09-09", "Student (Training)", "Gauteng", "Closed", "2026-09-09", "Not enrolled - could not afford", ""],
  ["Ayanda", "Mthembu", "Website form", "2026-09-10", "Learnership", "Eastern Cape", "New", "", "", ""],
  ["Palesa", "Mahlaba", "Social media", "2026-09-11", "Student (Training)", "Free State", "Contacted", "2026-09-14", "", "Saw the Spring intake drive."],
  ["Vusi", "Zwane", "Referral", "2026-09-14", "Farmer Support", "Mpumalanga", "Follow-up", "2026-09-15", "", ""],
  ["Refilwe", "Sithole", "Website form", "2026-09-16", "Internship", "North West", "New", "", "", ""],
  ["Mandla", "Nkabinde", "Event", "2026-09-18", "Learnership", "Mpumalanga", "New", "", "", ""],
];

const enquiries = (): EnquiryRecord[] =>
  ENQUIRIES.map(([firstName, surname, channel, received, programme, province, status, contacted, outcome, notes], i) => ({
    ...blankEnquiryRecord(),
    id: `mkt-demo-enquiry-${i + 1}`,
    createdAt: at(received),
    firstName,
    surname,
    cell: `08255501${String(i + 10)}`,
    email: `${firstName}.${surname}@example.com`.toLowerCase(),
    channel,
    dateReceived: received,
    programmeInterest: programme,
    province,
    contactVerified: Boolean(contacted),
    status,
    statusChanges: history(received, status, contacted || undefined),
    outcome,
    outcomeDate: outcome ? contacted : "",
    handledBy: "Zamo Shongwe",
    notes,
  }));

const campaign = (id: string, values: Partial<CampaignRecord>): CampaignRecord => ({
  ...blankCampaignRecord(),
  id: `mkt-demo-campaign-${id}`,
  createdAt: at(values.startDate ?? "2026-09-01"),
  ...values,
});

const partnership = (id: string, values: Partial<PartnershipRecord>): PartnershipRecord => ({
  ...blankPartnershipRecord(),
  id: `mkt-demo-partner-${id}`,
  createdAt: at("2026-09-01"),
  ...values,
});

export function createDemoMarketingDraft(): MarketingReport {
  const report = createBlankMarketingReport({
    cycleId: MARKETING_DEMO_CYCLE_ID,
    reportingPeriod: "September 2026",
    frequency: "Monthly",
    startDate: "2026-09-01",
    dueDate: "2026-09-20",
  });

  return {
    ...report,
    status: "Draft",
    savedAt: at("2026-09-19"),
    dataSource: { kind: "Manual Entry", enteredBy: "Zamo Shongwe", enteredAt: at("2026-09-19") },
    enquiries: { ...report.enquiries, records: enquiries() },
    campaigns: {
      ...report.campaigns,
      records: [
        campaign("spring", {
          name: "Spring intake drive",
          channel: "Facebook",
          status: "Completed",
          startDate: "2026-09-01",
          endDate: "2026-09-12",
          budget: 10000,
          spend: 9500,
          reach: 8200,
          reachTarget: 10000,
          likes: 240,
          comments: 35,
          shares: 58,
        }),
        campaign("radio", {
          name: "Radio learnership spots",
          channel: "Radio",
          status: "Active",
          startDate: "2026-09-03",
          endDate: "2026-09-19",
          budget: 12000,
          spend: 6000,
          reach: 3100,
          reachTarget: 5000,
        }),
        campaign("schools", {
          name: "Schools outreach",
          channel: "Schools",
          status: "Active",
          startDate: "2026-09-07",
          endDate: "2026-09-18",
          budget: 8000,
          spend: 1500,
          reach: 900,
          reachTarget: 3000,
        }),
      ],
    },
    partnerships: {
      ...report.partnerships,
      records: [
        partnership("college", {
          partner: "Delmas Community College",
          type: "Referral",
          status: "Active",
          startDate: "2026-02-01",
          endDate: "2027-01-31",
          contribution: "In kind",
          contactPerson: "J. Maseko",
        }),
        partnership("agri", {
          partner: "Highveld Agri Supplies",
          type: "Sponsorship",
          status: "Active",
          startDate: "2026-04-01",
          endDate: "2027-03-31",
          contribution: "Cash",
          value: 50000,
          contactPerson: "R. van Wyk",
        }),
        partnership("coop", {
          partner: "Sunrise Growers Co-op",
          type: "Placement",
          status: "Prospect",
          startDate: "2026-09-08",
          contribution: "None",
          contactPerson: "L. Radebe",
        }),
      ],
    },
    website: {
      ...report.website,
      records: [
        {
          ...blankWebsiteActivityRecord(),
          id: "mkt-demo-website-1",
          createdAt: at("2026-09-19"),
          period: "2026-09",
          startDate: "2026-09-01",
          endDate: "2026-09-18",
          sessions: 3000,
          uniqueVisitors: 2400,
          enquiriesFromSite: 4,
          conversions: 12,
          topLandingPage: "/courses",
        },
      ],
    },
  };
}
