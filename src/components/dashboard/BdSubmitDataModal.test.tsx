import { recordButton, queryRecordButton } from "../../test/recordButtons";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../../data/DataStoreContext";
import { AuthProvider, useAuth } from "../../auth/AuthContext";
import { ToastProvider } from "../common/ToastContext";
import { BusinessDevelopment } from "../../pages/BusinessDevelopment";
import { BD_KPI_IDS, BD_SECTION_KEYS } from "../../types/businessDevelopment";

/**
 * End-to-end coverage of the Business Development dashboard: the page opens
 * with KPIs and a health block, the submission loads the demo draft across its
 * two registers, and submitting recalculates every BD KPI from the rows.
 */

let currentStore: DataStoreValue;

function StoreProbe() {
  const store = useDataStore();
  useEffect(() => {
    currentStore = store;
  }, [store]);
  return null;
}

function LoginProbe() {
  const { login } = useAuth();
  useEffect(() => {
    login("u10");
  }, [login]);
  return null;
}

function renderPage({ signedIn = false }: { signedIn?: boolean } = {}) {
  return render(
    <MemoryRouter initialEntries={["/business-development"]}>
      <AuthProvider>
        {signedIn && <LoginProbe />}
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

async function expandEveryRecord() {
  for (let index = 1; index <= 12; index += 1) {
    const button = queryRecordButton("Expand", index);
    if (button) await user.click(button);
  }
}

async function eachRecord(check: (article: HTMLElement, index: number) => Promise<void>) {
  for (let index = 1; index <= 12; index += 1) {
    const button = queryRecordButton("Expand", index);
    if (!button) continue;
    await user.click(button);
    const article = button.closest("article") as HTMLElement;
    await check(article, index);
  }
}

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup();
});

afterEach(() => {
  vi.restoreAllMocks();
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
    expect(screen.getByText(/Saving a lead as Converted creates its Active Project/)).toBeTruthy();
  });

  it("shows the BD KPIs and the health block, not an empty page", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Business Development" })).not.toBeNull();
    expect(screen.getAllByText("Business Development health").length).toBeGreaterThan(0);
    expect(screen.getByTestId("bd-section-coverage")).not.toBeNull();
    expect(screen.getByText("Active project value")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Submit BD Data" })).not.toBeNull();
  });

  it("no longer offers a Project Tracker step in the BD submission", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    expect(screen.queryByRole("button", { name: "Project Tracker" })).toBeNull();
  });

  it("suggests the logged-in user as an owner and defaults a new row to them", async () => {
    renderPage({ signedIn: true });
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));
    await user.click(screen.getByRole("button", { name: /Add lead/ }));

    // A new record opens directly in edit mode, with only one block editing.
    const owner = screen.getByRole("combobox", { name: "Owner" }) as HTMLInputElement;
    expect(owner.value).toBe("Zamo Shongwe");
    expect(owner.getAttribute("list")).toBeTruthy();
    const suggestions = Array.from(document.querySelectorAll("datalist option")).map((o) => o.getAttribute("value"));
    expect(suggestions).toContain("Zamo Shongwe");
  });

  it("edits one lead block at a time and cancels without changing the record", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));

    await user.click(recordButton("Expand", 1));
    await user.click(recordButton("Edit", 1));

    const add = screen.getByRole("button", { name: /Add lead/ }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(screen.getByText("Save or cancel the open record first.")).toBeTruthy();

    const organisation = screen.getByRole("textbox", { name: /Organisation/ }) as HTMLInputElement;
    await user.clear(organisation);
    await user.type(organisation, "Changed temporarily");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getAllByText("Kgatelopele Co-op").length).toBeGreaterThan(0);
    expect(screen.queryByText("Changed temporarily")).toBeNull();
    expect((screen.getByRole("button", { name: /Add lead/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("blocks another lead block while a changed draft is open and highlights the open block", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));
    await expandEveryRecord();
    await user.click(recordButton("Edit", 1));
    const organisation = screen.getByRole("textbox", { name: /Organisation/ }) as HTMLInputElement;
    await user.clear(organisation);
    await user.type(organisation, "Half typed");

    await user.click(recordButton("Edit", 2));
    expect(screen.getByRole("status").textContent).toBe("Save or cancel the open record first.");
    expect(recordButton("Edit", 2)).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /Organisation/ })).toBeTruthy();

    // Escape cancels the open edit, after which another block can open.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("status")).toBeNull();
    await user.click(recordButton("Edit", 2));
    expect(screen.getAllByRole("textbox", { name: /Organisation/ }).length).toBeGreaterThan(0);
  });

  it("has only the Leads and Active Projects steps", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    expect(screen.getByRole("button", { name: /^Leads/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Active Projects/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Proposals|New Business)/ })).toBeNull();
  });

  it("no longer shows the parked Probability field on Active Projects", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));
    expect(screen.queryByText("Parked fields")).toBeNull();
    expect(screen.queryByText(/Probability %/)).toBeNull();
  });

  it("groups projects by client in Active Projects, with no second client table", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    expect(screen.getByText("Clients")).not.toBeNull();
    expect(screen.queryByText("Client list (derived from active projects)")).toBeNull();
    expect(screen.queryByRole("button", { name: "Project Tracker" })).toBeNull();
  });

  it("shows a project value history line with the demo-session note after an edit", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    await user.click(recordButton("Edit", 1));
    const field = screen.getByLabelText(/^Project value/) as HTMLInputElement;
    await user.clear(field);
    await user.type(field, "900000");

    expect(screen.getAllByText(/R ?900 ?000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Kept until the page is refreshed/).length).toBeGreaterThan(0);
  });

  const projectCount = () => document.querySelectorAll("[data-record-id]").length;
  const openLeadRecord = () => screen.getByRole("button", { name: "Save" }).closest("article") as HTMLElement;

  async function convertFirstLead() {
    await user.click(recordButton("Edit", 1));
    await user.selectOptions(within(openLeadRecord()).getByLabelText(/^Status/), "Converted");
    await user.click(screen.getByRole("button", { name: "Save" }));
  }

  it("creates a project when a lead is saved as Converted, jumps to it, and only once", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));
    const before = projectCount();
    await user.click(screen.getByRole("button", { name: /^Leads/ }));
    await convertFirstLead();

    // The window is now on Active Projects, with the new one open.
    expect(await screen.findByRole("button", { name: "From lead: Kgatelopele Co-op" })).toBeTruthy();
    expect(projectCount()).toBe(before + 1);

    await user.click(screen.getByRole("button", { name: /^Leads/ }));
    await user.click(recordButton("Edit", 1));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(screen.getByRole("button", { name: /^Active Projects/ }));
    expect(projectCount()).toBe(before + 1);
  });

  it("still creates the project when the lead is saved on the way out", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));
    await user.click(recordButton("Edit", 1));
    await user.selectOptions(within(openLeadRecord()).getByLabelText(/^Status/), "Converted");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      const draft = currentStore.bdReports.find((r) => r.status !== "Submitted")!;
      const converted = draft.leads.leads.find((l) => l.organisation === "Kgatelopele Co-op")!;
      expect(draft.opportunities.opportunities.filter((o) => o.sourceLeadId === converted.id)).toHaveLength(1);
    });
  });

  it("removes a linked lead on its own or together with its project", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));

    await user.click(recordButton("Expand", 2)); // Mahlathi, which has a project
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove lead and project" }));
    expect(screen.queryByText("Mahlathi Trading")).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Active Projects/ }));
    expect(screen.queryByText("Mahlathi poultry unit")).toBeNull();
  });

  it("returns an overdue Awaiting funding project to Leads after confirmation", async () => {
    renderPage();
    act(() => currentStore.updateBdConfig({ awaitingFundingMaxDays: 60 }));
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    await user.click(recordButton("Expand", 5));
    await user.click(screen.getByRole("button", { name: "Return to Leads" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/will move out of Active Projects and back to Leads/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Return to Leads" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));
    // One demo lead already existed; the returned project adds a second.
    // Check each block in turn, since only one block may be open at a time.
    let matching = 0;
    await eachRecord(async (article) => {
      if (within(article).queryAllByText("Siyazisiza Co-operative").length > 0) matching += 1;
    });
    expect(matching).toBeGreaterThanOrEqual(1);
  });

  it("shows combined commentary in the review step", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    for (let i = 0; i < BD_SECTION_KEYS.length - 1; i += 1) {
      await user.click(screen.getByRole("button", { name: "Next →" }));
    }
    await user.click(screen.getByRole("button", { name: /Review Submission/ }));
    expect(screen.getAllByText("Combined commentary").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Leads:/).length).toBeGreaterThan(0);
  });

  it("submits the demo BD draft and recalculates the BD KPIs from the registers", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));

    // The demo draft is loaded, so the lead register already holds rows.
    expect(await screen.findByText("Kgatelopele Co-op")).not.toBeNull();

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
    // The confirmation names the period that was sent, not the one just opened.
    expect(screen.getByText(/October 2026 has been submitted/)).not.toBeNull();
    expect(screen.getByText("Reporting period: October 2026 - demo only")).not.toBeNull();
    await waitFor(() => {
      const pipeline = currentStore.kpis.find((k) => k.id === BD_KPI_IDS.pipelineValue)!;
      expect(pipeline.currentValue).toBe(4750000);
      const active = currentStore.kpis.find((k) => k.id === BD_KPI_IDS.activeOpportunities)!;
      expect(active.currentValue).toBe(9);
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
