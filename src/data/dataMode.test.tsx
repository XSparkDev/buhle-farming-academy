import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useEffect, type ReactNode } from "react";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { ToastProvider } from "../components/common/ToastContext";
import { DataModeProvider } from "./DataModeProvider";
import { useDataStore, type DataStoreValue } from "./DataStoreContext";
import { currentPeriod, readDataMode, realCycles } from "./dataMode";
import { DEMO_CYCLES } from "./cyclesData";
import { getEffectiveStatus } from "./cycleEngine";
import { createDemoMarketingDraft } from "./marketingDemo";
import { ExecutiveOverview } from "../pages/ExecutiveOverview";
import { Administration } from "../pages/Administration";
import { Finance } from "../pages/Finance";
import { Operations } from "../pages/Operations";
import { Farming } from "../pages/Farming";
import { Hr } from "../pages/Hr";
import { Marketing } from "../pages/Marketing";
import { Alumni } from "../pages/Alumni";
import { BusinessDevelopment } from "../pages/BusinessDevelopment";
import { RiskCentre } from "../pages/RiskCentre";
import { CorrectiveActions } from "../pages/CorrectiveActions";
import { Reports } from "../pages/Reports";
import { DataSubmissions } from "../pages/DataSubmissions";

const latest = {} as { store: DataStoreValue };
function Probe() {
  const store = useDataStore();
  useEffect(() => {
    latest.store = store;
  });
  return null;
}

function SignedIn({ children }: { children: ReactNode }) {
  const { user, users, login } = useAuth();
  useEffect(() => {
    if (!user) login(users.find((u) => u.role === "admin")?.id ?? "u9");
  }, [user, users, login]);
  return <>{children}</>;
}

// The demo sign-in reads the store's user list, which real data leaves empty, so
// it sits outside the store here, as real sign-in does in the application.
function renderPage(page: ReactNode, path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <SignedIn>
            <DataModeProvider sampleMarketingReports={[createDemoMarketingDraft()]}>
              <Probe />
              <Routes>
                <Route path="*" element={page} />
              </Routes>
            </DataModeProvider>
          </SignedIn>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("reporting periods for real data", () => {
  const today = new Date(2026, 10, 30, 14, 0);

  it("follows today's date and is due on the period's last day", () => {
    expect(currentPeriod("Monthly", today)).toEqual({
      reportingPeriod: "November 2026",
      startDate: "2026-11-01",
      dueDate: "2026-11-30",
    });
    expect(currentPeriod("Quarterly", today).reportingPeriod).toBe("Q4 2026");
    expect(currentPeriod("Per Season", today)).toMatchObject({ reportingPeriod: "2026/27 Season", dueDate: "2027-06-30" });
  });

  it("starts every collected dataset untouched, and not late on the day it is due", () => {
    const cycles = realCycles(DEMO_CYCLES, today);
    expect(new Set(cycles.map((c) => c.department)).size).toBe(8);
    for (const cycle of cycles) {
      expect(cycle).toMatchObject({ completionPct: 0, submittedBy: undefined, notes: undefined });
      expect(getEffectiveStatus(cycle, today)).toBe("Open");
    }
    const monthly = cycles.find((c) => c.department === "Finance")!;
    expect(getEffectiveStatus(monthly, new Date("2026-12-01T09:00:00Z"))).toBe("Overdue");
  });
});

describe("real data mode", () => {
  beforeEach(() => localStorage.setItem("buhle.dataMode", "real"));

  it("holds definitions only: no sample figures, risks, actions or drafts", () => {
    renderPage(<ExecutiveOverview />);
    const { store } = latest;
    expect(store.kpis.length).toBeGreaterThan(50);
    expect(store.kpis.filter((k) => k.dataAvailable !== false)).toEqual([]);
    expect(store.kpis.filter((k) => k.currentValue !== 0 || k.history.length > 0)).toEqual([]);
    for (const empty of [store.risks, store.actions, store.bdReports, store.academyReports, store.marketingReports, store.trackedProjects, store.auditLog]) {
      expect(empty).toEqual([]);
    }
    expect(store.kpis.find((k) => k.id === "kpi-revenue")!.target).toBeGreaterThan(0);
  });

  it("shows no score instead of a critical one when nothing is entered", () => {
    renderPage(<ExecutiveOverview />);
    expect(screen.getAllByText("No data yet").length).toBeGreaterThan(0);
    expect(screen.queryByText("Critical - Act Now")).toBeNull();
    expect(screen.queryByText(/R\s?4\.82m/)).toBeNull();
    expect(screen.getByText(/not saved yet/)).not.toBeNull();
  });

  const pages: [string, ReactNode, string][] = [
    ["Finance", <Finance key="Finance-1" />, "Submit Finance Data"],
    ["Operations", <Operations key="Operations-2" />, "Submit Data"],
    ["Farmer Support", <Farming key="Farming-3" />, "Submit Data"],
    ["Human Resources", <Hr key="Hr-4" />, "Submit HR Data"],
    ["Marketing", <Marketing key="Marketing-5" />, "Submit Data"],
    ["Academy", <Alumni key="Alumni-6" />, "Submit Academy Data"],
    ["Business Development", <BusinessDevelopment key="BusinessDevelopment-7" />, "Submit BD Data"],
  ];
  it.each(pages)("opens the %s page and its submission window empty", async (_name, page, button) => {
    const user = userEvent.setup();
    renderPage(page);
    expect(screen.queryByText("Critical - Act Now")).toBeNull();
    await user.click(screen.getByRole("button", { name: button }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Reporting period: .* - not saved yet/)).not.toBeNull();
    expect(within(dialog).queryByText(/No open .* reporting cycle/)).toBeNull();
    // Rows that only exist in the sample drafts.
    expect(screen.queryByText("Kgatelopele Co-op")).toBeNull();
    expect(screen.queryByText("Plant Production NQF 2")).toBeNull();
  });

  it("opens the Alumni window empty", async () => {
    const user = userEvent.setup();
    renderPage(<Alumni />, "/alumni?view=alumni");
    await user.click(screen.getByRole("button", { name: "Submit Alumni Data" }));
    expect(within(screen.getByRole("dialog")).getByText(/- not saved yet/)).not.toBeNull();
  });

  it.each([
    ["Risk Centre", <RiskCentre key="RiskCentre-1" />],
    ["Corrective Actions", <CorrectiveActions key="CorrectiveActions-2" />],
    ["Reports", <Reports key="Reports-3" />],
    ["Board Pack", <Reports key="Reports-4" />],
    ["Data", <DataSubmissions key="DataSubmissions-5" />],
  ] as [string, ReactNode][])("renders %s with nothing entered", (name, page) => {
    renderPage(page, name === "Board Pack" ? "/reports?view=board" : "/");
    expect(screen.getByRole("heading", { level: 1 })).not.toBeNull();
    expect(screen.queryByText("Operating deficit")).toBeNull();
    if (name === "Board Pack") expect(screen.getByText("No data yet")).not.toBeNull();
  });
});

describe("the toggle in Settings", () => {
  const toggle = (name: string) => screen.getByRole("button", { name });

  it("starts on sample data and changes only after confirming", async () => {
    const user = userEvent.setup();
    renderPage(<Administration />);
    expect(toggle("Sample data").getAttribute("aria-pressed")).toBe("true");
    expect(latest.store.risks.length).toBeGreaterThan(0);

    await user.click(toggle("Real data"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(latest.store.dataMode).toBe("sample");

    await user.click(toggle("Real data"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Switch" }));
    expect(latest.store.dataMode).toBe("real");
    expect(latest.store.risks).toEqual([]);
    expect(toggle("Real data").getAttribute("aria-pressed")).toBe("true");
    expect(readDataMode()).toBe("real");
  });

  it("brings the sample data back when switched back", async () => {
    localStorage.setItem("buhle.dataMode", "real");
    const user = userEvent.setup();
    renderPage(<Administration />);
    await user.click(toggle("Sample data"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Switch" }));
    expect(latest.store.risks.length).toBeGreaterThan(0);
    expect(latest.store.marketingReports.length).toBe(1);
    expect(readDataMode()).toBe("sample");
  });
});
