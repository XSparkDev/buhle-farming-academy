import { createBlankMarketingReport } from "../../data/marketingSeed";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../../auth/AuthContext";
import { ToastProvider } from "../common/ToastContext";
import { DataStoreProvider } from "../../data/DataStoreContext";
import { HrSubmitDataModal } from "./HrSubmitDataModal";
import { FinanceSubmitDataModal } from "./FinanceSubmitDataModal";
import { OperationsSubmitDataModal } from "./OperationsSubmitDataModal";
import { FarmingSubmitDataModal } from "./FarmingSubmitDataModal";
import { AcademySubmitDataModal } from "./AcademySubmitDataModal";
import { AlumniSubmitDataModal } from "./AlumniSubmitDataModal";
import { MarketingSubmitDataModal } from "./MarketingSubmitDataModal";
import { BdSubmitDataModal } from "./businessDevelopment/BdSubmitDataModal";
import { SourceTag } from "./RegisterChrome";
import { WebsiteSection } from "./marketing/MarketingSections";
import { DEFAULT_MARKETING_CONFIG, blankWebsiteActivityRecord } from "../../data/marketingSeed";

function renderWithProviders(children: React.ReactNode) {
  return render(
    <AuthProvider>
      <ToastProvider>
        <DataStoreProvider>{children}</DataStoreProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

const MODALS = [
  ["HR", HrSubmitDataModal],
  ["Finance", FinanceSubmitDataModal],
  ["Operations", OperationsSubmitDataModal],
  ["Farmer Support", FarmingSubmitDataModal],
  ["Academy", AcademySubmitDataModal],
  ["Alumni", AlumniSubmitDataModal],
  ["Marketing", MarketingSubmitDataModal],
  ["Business Development", BdSubmitDataModal],
] as const;

describe("CSV buttons only where a file is expected", () => {
  it.each(MODALS)("no register-level CSV buttons in %s", (_name, Modal) => {
    renderWithProviders(<Modal open onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: "Download template" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Import CSV" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Expand all" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Collapse all" })).toBeNull();
  });
});

describe("small data source tag", () => {
  it("shows only the Data source label", () => {
    render(<SourceTag kind="Manual entry" period="2026-09" />);
    expect(screen.getByText("Data source")).toBeTruthy();
    expect(screen.queryByText(/Reporting period:/)).toBeNull();
  });

  it("carries the source and period in its tooltip", async () => {
    const user = userEvent.setup();
    render(<SourceTag kind="CSV import" period="2026-09" detail="analytics.csv" />);
    await user.click(screen.getByText("Data source"));
    expect(screen.getByRole("tooltip").textContent).toContain("CSV import");
    expect(screen.getByRole("tooltip").textContent).toContain("Period 2026-09");
    expect(screen.getByRole("tooltip").textContent).toContain("analytics.csv");
  });

  it("marks a failed import inside the tooltip", async () => {
    const user = userEvent.setup();
    render(<SourceTag kind="Import failed" period="2026-09" detail="Bad column" />);
    await user.click(screen.getByText("Data source"));
    expect(screen.getByRole("tooltip").textContent).toContain("Bad column");
  });
});

function renderWebsite(records: ReturnType<typeof blankWebsiteActivityRecord>[] = []) {
  const blank = createBlankMarketingReport({
    cycleId: "c",
    reportingPeriod: "2026-09",
    frequency: DEFAULT_MARKETING_CONFIG.reportingFrequency,
    startDate: "2026-09-01",
    dueDate: "2026-09-20",
  });
  const report = {
    ...blank,
    website: { records, notApplicable: false, commentary: "" },
    dataSource: { kind: "Analytics Import" as const },
  };
  return renderWithProviders(
    <WebsiteSection
      report={report as never}
      data={report.website as never}
      onChange={() => {}}
      kpis={[]}
      config={DEFAULT_MARKETING_CONFIG}
    />
  );
}

describe("read-only Website Activity register", () => {
  it("shows exactly one Import CSV button", () => {
    renderWebsite();
    expect(screen.getAllByRole("button", { name: "Import CSV" })).toHaveLength(1);
  });

  it("does not offer a template or an export", () => {
    renderWebsite();
    expect(screen.queryByRole("button", { name: "Download template" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });

  it("shows the empty state before any import", () => {
    renderWebsite();
    expect(screen.getByText("No website activity imported yet.")).toBeTruthy();
  });

  it("lists the expected column headings under the button", () => {
    renderWebsite();
    expect(screen.getByText(/Expected columns: Period, Start date, End date/)).toBeTruthy();
  });

  it("shows the compact read-only table headings", () => {
    renderWebsite([{ ...blankWebsiteActivityRecord(), id: "w1", period: "2026-09" }]);
    for (const heading of ["Period", "Sessions", "Unique visitors", "Enquiries from site", "Conversions", "Top landing page"]) {
      expect(screen.getAllByText(heading).length).toBeGreaterThan(0);
    }
  });

  it("renders imported rows without a pencil", () => {
    renderWebsite([{ ...blankWebsiteActivityRecord(), id: "w1", period: "2026-09" }]);
    expect(screen.queryByRole("button", { name: /^Edit record/ })).toBeNull();
  });

  it("renders imported rows without a remove button", () => {
    renderWebsite([{ ...blankWebsiteActivityRecord(), id: "w1", period: "2026-09" }]);
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("keeps the Not Applicable toggle", () => {
    renderWebsite();
    expect(screen.getByRole("checkbox", { name: /does not apply this period/ })).toBeTruthy();
  });

  it("opens the import wizard from its only button", async () => {
    const user = userEvent.setup();
    renderWebsite();
    await user.click(screen.getByRole("button", { name: "Import CSV" }));
    expect(await screen.findByText(/Map the columns, check the preview/)).toBeTruthy();
  });

  it("explains the CSV import data source", () => {
    renderWebsite();
    expect(screen.getByText(/CSV import = loaded/)).toBeTruthy();
  });

  it("keeps the reconciliation readout", async () => {
    const user = userEvent.setup();
    renderWebsite();
    await user.click(screen.getByRole("button", { name: "Readout details" }));
    expect(screen.getAllByText("Site vs enquiry register").length).toBeGreaterThan(0);
  });

  it("has no manual entry fields in the register", () => {
    renderWebsite([{ ...blankWebsiteActivityRecord(), id: "w1", period: "2026-09" }]);
    expect(screen.queryByLabelText(/^Top landing page/)).toBeNull();
    expect(screen.queryByLabelText(/^Start date/)).toBeNull();
  });
});
