import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../../data/DataStoreContext";
import { AuthProvider } from "../../auth/AuthContext";
import { ToastProvider } from "../common/ToastContext";
import { BusinessDevelopment } from "../../pages/BusinessDevelopment";
import { BD_KPI_IDS, BD_SECTION_KEYS } from "../../types/businessDevelopment";

/**
 * End-to-end coverage of the Business Development dashboard: the page opens
 * with KPIs and a health block, the submission loads the demo draft across its
 * four registers, and submitting recalculates every BD KPI from the rows.
 */

let currentStore: DataStoreValue;

function StoreProbe() {
  const store = useDataStore();
  useEffect(() => {
    currentStore = store;
  }, [store]);
  return null;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/business-development"]}>
      <AuthProvider>
        <ToastProvider>
          <DataStoreProvider>
            <StoreProbe />
            <BusinessDevelopment />
          </DataStoreProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup();
});

describe("Business Development dashboard", () => {
  it("lets Administration change BD configuration used by validation and the engine", () => {
    renderPage();
    act(() => currentStore.updateBdConfig({ minContactsPerQuarter: 6, contactChannels: ["Email"] }));
    expect(currentStore.bdConfig.minContactsPerQuarter).toBe(6);
    expect(currentStore.bdConfig.contactChannels).toEqual(["Email"]);
    expect(currentStore.auditLog.some((entry) => entry.action === "bd_config_updated")).toBe(true);
  });

  it("offers a collapsed How this works guide in the BD modal", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));

    const summary = screen.getByText("How this works");
    expect(summary.closest("details")?.hasAttribute("open")).toBe(false);
    await user.click(summary);
    expect(screen.getByText(/Complete means the section has enough rows/)).toBeTruthy();
    expect(screen.getByText(/Move to Active Projects turns a Converted lead/)).toBeTruthy();
  });

  it("shows the BD KPIs and the health block, not an empty page", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Business Development" })).not.toBeNull();
    expect(screen.getByText("Business Development health")).not.toBeNull();
    expect(screen.getByTestId("bd-section-coverage")).not.toBeNull();
    expect(screen.getByText("Active project value")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Submit BD Data" })).not.toBeNull();
  });

  it("shows the derived client list and the Project Tracker placeholder in Active Projects", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    expect(screen.getByText("Client list (derived from active projects)")).not.toBeNull();
    expect(screen.getByText("Project Tracker (coming soon)")).not.toBeNull();
  });

  it("shows a project value history line with the demo-session note after an edit", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    const row = screen.getByRole("group", { name: /Row 1/ });
    const field = within(row).getByLabelText(/^Project value/);
    await user.clear(field);
    await user.type(field, "900000");

    expect(within(row).getByText(/R ?900 ?000/)).not.toBeNull();
    expect(within(row).getAllByText(/Kept for this demo session only/).length).toBeGreaterThan(0);
  });

  it("moves a converted lead into Active Projects once", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));

    const moves = screen.getAllByRole("button", { name: "Move to Active Projects" });
    expect(moves.length).toBe(2); // two demo leads are Converted
    await user.click(moves[0]);
    expect(screen.getAllByText("Moved").length).toBe(1);
    expect(screen.getAllByRole("button", { name: "Move to Active Projects" }).length).toBe(1);
  });

  it("carries a won proposal forward once", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));

    const carries = screen.getAllByRole("button", { name: "Carry forward" });
    expect(carries.length).toBe(1);
    await user.click(carries[0]);
    expect(screen.getByText("Carried forward")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Carry forward" })).toBeNull();
  });

  it("submits the demo BD draft and recalculates the BD KPIs from the registers", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));

    // The demo draft is loaded, so the lead register already holds rows.
    expect(await screen.findByDisplayValue("Kgatelopele Co-op")).not.toBeNull();

    // Walk the sections to the review page. The count comes from the registry
    // itself so adding or removing a section cannot silently skip the review.
    for (let i = 0; i < BD_SECTION_KEYS.length - 1; i += 1) {
      await user.click(screen.getByRole("button", { name: "Next →" }));
    }
    await user.click(screen.getByRole("button", { name: /Review Submission/ }));
    await screen.findByText(/Review before submitting/);

    const submitButtons = screen.getAllByRole("button", { name: "Submit BD Data" });
    await user.click(submitButtons[submitButtons.length - 1]);

    await screen.findByText("Business Development data submitted");
    await waitFor(() => {
      const pipeline = currentStore.kpis.find((k) => k.id === BD_KPI_IDS.pipelineValue)!;
      expect(pipeline.currentValue).toBe(3800000);
      const active = currentStore.kpis.find((k) => k.id === BD_KPI_IDS.activeOpportunities)!;
      expect(active.currentValue).toBe(7);
      const winRate = currentStore.kpis.find((k) => k.id === BD_KPI_IDS.proposalWinRate)!;
      expect(winRate.currentValue).toBe(50);
      const won = currentStore.kpis.find((k) => k.id === BD_KPI_IDS.newBusinessWon)!;
      expect(won.currentValue).toBe(950000);
    });
    expect(currentStore.bdReports.find((r) => r.status === "Submitted")).toBeDefined();
    expect(currentStore.cycles.some((c) => c.department === "Business Development" && c.status === "Upcoming")).toBe(
      true
    );
  });
});
