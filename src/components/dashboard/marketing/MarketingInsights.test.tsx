import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../../../auth/AuthContext";
import { DataStoreProvider } from "../../../data/DataStoreContext";
import { averageDaysToFirstContact, enquiryFunnel } from "../../../data/marketingEngine";
import { blankCampaignRecord, blankEnquiryRecord, MARKETING_SUBMISSION_KPIS } from "../../../data/marketingSeed";
import { MARKETING_SECTION_KEYS } from "../../../types/marketing";
import type { CampaignRecord, EnquiryRecord } from "../../../types/marketing";
import { ProgressBar } from "../../kpi/Infographics";
import { progressTone } from "../../kpi/progressTone";
import { ToastProvider } from "../../common/ToastContext";
import { MarketingSubmitDataModal } from "../MarketingSubmitDataModal";
import { CampaignBars } from "./CampaignBars";
import { CampaignOverview } from "./CampaignOverview";
import { EnquiryInsights } from "./EnquiryInsights";

const enquiry = (id: string, extra: Partial<EnquiryRecord>): EnquiryRecord => ({
  ...blankEnquiryRecord(),
  id,
  channel: "Phone",
  programmeInterest: "Learnership",
  province: "Gauteng",
  dateReceived: "2026-11-01",
  status: "New",
  ...extra,
});

const campaign = (id: string, extra: Partial<CampaignRecord>): CampaignRecord => ({
  ...blankCampaignRecord(),
  id,
  name: id,
  channel: "Radio",
  status: "Active",
  ...extra,
});

describe("Lead Generation is gone", () => {
  it("has no section or KPI left", () => {
    expect(MARKETING_SECTION_KEYS).toEqual(["enquiries", "campaigns", "partnerships", "website"]);
    expect(MARKETING_SUBMISSION_KPIS.map((k) => k.id).filter((id) => id.startsWith("kpi-lead"))).toEqual([]);
  });
});

describe("enquiry insights", () => {
  const records = [
    enquiry("a", { status: "New" }),
    enquiry("b", { status: "Contacted", statusChanges: [{ from: "New", to: "Contacted", at: "2026-11-04T00:00:00.000Z", by: "Z" }] }),
    enquiry("c", { status: "Closed", outcome: "Enrolled" }),
    enquiry("d", { status: "Follow-up", province: "Limpopo" }),
    enquiry("dup", { status: "Closed", outcome: "Duplicate" }),
  ];

  it("builds a funnel that only narrows", () => {
    expect(enquiryFunnel(records).map((s) => [s.label, s.value])).toEqual([
      ["New", 4],
      ["Contacted", 3],
      ["Follow-up", 2],
      ["Closed", 1],
      ["Enrolled", 1],
    ]);
    expect(averageDaysToFirstContact(records)).toBe(3);
    expect(averageDaysToFirstContact([records[0]])).toBeNull();
  });

  it("shows the funnel, bars, donut and response time", () => {
    render(<EnquiryInsights records={records} />);
    expect(screen.getByRole("img", { name: /New: 4, Contacted: 3/ })).toBeTruthy();
    expect(screen.getByText("75%")).toBeTruthy();
    expect(screen.getByRole("img", { name: /Enquiries by channel: Phone 5/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Enquiries by province: Gauteng 4, Limpopo 1/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Enquiries by programme: Learnership 5/ })).toBeTruthy();
    expect(screen.getByText("3 days")).toBeTruthy();
  });

  it("can be collapsed and opened again", async () => {
    const user = userEvent.setup();
    render(<EnquiryInsights records={records} />);
    await user.click(screen.getByRole("button", { name: "Collapse Insights" }));
    expect(screen.queryByRole("img")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Expand Insights" }));
    expect(screen.getByRole("img", { name: /New: 4/ })).toBeTruthy();
  });

  it("has an empty state", () => {
    render(<EnquiryInsights records={[]} />);
    expect(screen.getByText(/No enquiries yet/)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("sits straight under the figures in the submission", () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <ToastProvider>
            <DataStoreProvider>
              <MarketingSubmitDataModal open onClose={() => {}} />
            </DataStoreProvider>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByTestId("section-panel").nextElementSibling).toBe(screen.getByTestId("enquiry-insights"));
  });
});

describe("campaign colours", () => {
  it("follows the reach, spend and time rules at their edges", () => {
    expect([39.9, 40, 79.9, 80].map((p) => progressTone("reach", p))).toEqual(["red", "orange", "orange", "green"]);
    expect([90, 90.1, 100, 100.1].map((p) => progressTone("spend", p))).toEqual(["green", "orange", "orange", "red"]);
    expect([10, 100, 150].map((p) => progressTone("time", p))).toEqual(["neutral", "neutral", "neutral"]);
  });

  it("never shows overspend in green, and never reads it as 100%", () => {
    render(<ProgressBar kind="spend" label="Spend vs budget" value={1002} target={1000} />);
    const bar = screen.getByRole("img", { name: /101 percent/ });
    expect(bar.getAttribute("data-tone")).toBe("red");
    expect(bar.innerHTML).not.toMatch(/emerald/);
  });

  it("shows all three bars on a closed card", () => {
    render(
      <CampaignBars campaign={campaign("c", { reach: 300, reachTarget: 1000, spend: 950, budget: 1000, startDate: "2026-01-01", endDate: "2026-02-01" })} />
    );
    const tones = screen.getAllByRole("img").map((bar) => bar.getAttribute("data-tone"));
    expect(tones).toEqual(["red", "orange", "neutral"]);
  });
});

describe("campaign overview", () => {
  it("compares reach with target using only campaigns that have one", () => {
    render(
      <CampaignOverview
        records={[campaign("a", { reach: 900, reachTarget: 1000 }), campaign("b", { reach: 500, status: "Planned" })]}
      />
    );
    expect(screen.getByRole("img", { name: "Total reach vs total target: 900 of 1000, 90 percent" })).toBeTruthy();
    expect(screen.getByText(/1 campaign has no reach target/)).toBeTruthy();
    expect(screen.getByRole("img", { name: /Campaigns by status: Active 1, Planned 1/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Reach by channel: Radio 1400/ })).toBeTruthy();
  });

  it("is on screen in the Campaigns step without opening any details", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <ToastProvider>
            <DataStoreProvider>
              <MarketingSubmitDataModal open onClose={() => {}} />
            </DataStoreProvider>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    await user.click(screen.getByRole("button", { name: /^Campaigns/ }));
    expect(within(screen.getByTestId("campaign-overview")).getByText("All campaigns")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /details/i })).toBeNull();
  });
});
