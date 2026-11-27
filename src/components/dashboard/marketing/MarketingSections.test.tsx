import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { DataStoreProvider } from "../../../data/DataStoreContext";
import { AuthProvider } from "../../../auth/AuthContext";
import { ToastProvider } from "../../common/ToastContext";
import {
  blankCampaignRecord,
  blankLeadSourceRecord,
  blankPartnershipRecord,
  blankWebsiteActivityRecord,
  createBlankMarketingReport,
  DEFAULT_MARKETING_CONFIG,
} from "../../../data/marketingSeed";
import { CampaignSection, LeadSection, PartnershipSection, WebsiteSection } from "./MarketingSections";

const config = DEFAULT_MARKETING_CONFIG;

function blank() {
  return createBlankMarketingReport({
    cycleId: "cyc-marketing-test",
    reportingPeriod: "September 2026",
    frequency: config.reportingFrequency,
    startDate: "2026-09-01",
    dueDate: "2026-09-30",
  });
}

/** The section needs somewhere to hold one open record, but these tests only
 *  read collapsed records and use the display filters, so a stable stub is
 *  enough. */
const editProps = {
  edit: null,
  setEdit: () => {},
};

function renderSection(node: ReactNode) {
  return render(
    <AuthProvider>
      <ToastProvider>
        <DataStoreProvider>{node}</DataStoreProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

describe("Marketing register readouts", () => {
  it("shows reach, spend and time progress with a reach-target prompt and channel visuals", async () => {
    const report = blank();
    report.campaigns.records = [
      {
        ...blankCampaignRecord(),
        id: "c1",
        name: "Spring drive",
        channel: "Facebook",
        status: "Active",
        startDate: "2026-09-01",
        endDate: "2026-09-30",
        budget: 1000,
        spend: 500,
        reach: 800,
        reachTarget: 1000,
      },
      { ...blankCampaignRecord(), id: "c2", name: "No target", channel: "Email", status: "Planned" },
    ];

    renderSection(
      <CampaignSection
        report={report}
        data={report.campaigns}
        onChange={() => {}}
        kpis={[]}
        config={config}
        {...editProps}
      />
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    expect(screen.getAllByRole("img", { name: /Reach vs target/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img", { name: /Spend vs budget/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img", { name: /Time elapsed/ }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Expand record 2" }));
    expect(screen.getByText("Set a reach target to see a progress bar.")).toBeTruthy();
    expect(screen.getByRole("img", { name: /Campaigns by channel group/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Reach by channel group/ })).toBeTruthy();
  });

  it("filters compact lead records without changing the underlying register", async () => {
    const user = userEvent.setup();
    const report = blank();
    report.leads.records = [
      { ...blankLeadSourceRecord(), id: "l1", source: config.leadSources[0], period: "2026-09", leadsGenerated: 40 },
      { ...blankLeadSourceRecord(), id: "l2", source: config.leadSources[1], period: "2026-09", leadsGenerated: 10 },
    ];

    renderSection(
      <LeadSection
        report={report}
        data={report.leads}
        onChange={() => {}}
        kpis={[]}
        config={config}
        {...editProps}
      />
    );

    expect(document.querySelectorAll("article")).toHaveLength(2);
    await user.type(screen.getByRole("searchbox", { name: /Search source or period/ }), "Social media");
    expect(document.querySelectorAll("article")).toHaveLength(1);
    expect(screen.getByText("Social media")).toBeTruthy();
    expect(report.leads.records).toHaveLength(2);
  });

  it("shows partnership status as a chip and prints the created timestamp", async () => {
    const user = userEvent.setup();
    const report = blank();
    report.partnerships.records = [
      {
        ...blankPartnershipRecord(),
        id: "p1",
        partner: "Local college",
        status: "Active",
        createdAt: "2026-09-01T08:00:00.000Z",
      },
    ];

    renderSection(
      <PartnershipSection
        report={report}
        data={report.partnerships}
        onChange={() => {}}
        kpis={[]}
        config={config}
        {...editProps}
      />
    );

    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    expect(screen.getByText("Created")).toBeTruthy();
  });

  it("shows imported website periods in a read-only compact table", () => {
    const report = blank();
    report.website.records = [
      {
        ...blankWebsiteActivityRecord(),
        id: "w1",
        period: "2026-09",
        sessions: 3000,
        uniqueVisitors: 2500,
        enquiriesFromSite: 40,
        conversions: 12,
        topLandingPage: "/courses",
        createdAt: "2026-09-01T08:00:00.000Z",
      },
    ];

    renderSection(
      <WebsiteSection
        report={report}
        data={report.website}
        onChange={() => {}}
        kpis={[]}
        config={config}
      />
    );

    expect(screen.getAllByText("Sessions").length).toBeGreaterThan(0);
    expect(screen.getByText("2026-09")).toBeTruthy();
    expect(screen.getByText("/courses")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Expand record 1/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
    expect(screen.getByRole("button", { name: /^Import CSV$/ })).toBeTruthy();
  });

});
