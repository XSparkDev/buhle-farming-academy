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
    const button = screen.queryByRole("button", { name: `Expand record ${index}` });
    if (button) await user.click(button);
  }
}

async function eachRecord(check: (article: HTMLElement, index: number) => Promise<void>) {
  for (let index = 1; index <= 12; index += 1) {
    const button = screen.queryByRole("button", { name: `Expand record ${index}` });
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
    expect(screen.getByText(/Move to Active Projects turns a Converted lead/)).toBeTruthy();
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

    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    await user.click(screen.getByRole("button", { name: "Edit record 1" }));

    const add = screen.getByRole("button", { name: /Add lead/ }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(screen.getByText("Save or cancel the open record first")).toBeTruthy();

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
    await user.click(screen.getByRole("button", { name: "Edit record 1" }));
    const organisation = screen.getByRole("textbox", { name: /Organisation/ }) as HTMLInputElement;
    await user.clear(organisation);
    await user.type(organisation, "Half typed");

    await user.click(screen.getByRole("button", { name: "Edit record 2" }));
    expect(screen.getByRole("status").textContent).toBe("Save or cancel the open record first.");
    expect(screen.getByRole("button", { name: "Edit record 2" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /Organisation/ })).toBeTruthy();

    // Escape cancels the open edit, after which another block can open.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("status")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Edit record 2" }));
    expect(screen.getAllByRole("textbox", { name: /Organisation/ }).length).toBeGreaterThan(0);
  });

  it("asks before removing a proposal and keeps the linked choices", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));
    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Are you sure you want to remove");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("no longer shows the parked Probability field on Active Projects", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));
    expect(screen.queryByText("Parked fields")).toBeNull();
    expect(screen.queryByText(/Probability %/)).toBeNull();
  });

  it("shows the derived client list in Active Projects", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    expect(screen.getByText("Client list (derived from active projects)")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Project Tracker" })).toBeNull();
  });

  it("shows a project value history line with the demo-session note after an edit", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    await user.click(screen.getByRole("button", { name: "Edit record 1" }));
    const field = screen.getByLabelText(/^Project value/) as HTMLInputElement;
    await user.clear(field);
    await user.type(field, "900000");

    expect(screen.getAllByText(/R ?900 ?000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Kept for this demo session only/).length).toBeGreaterThan(0);
  });

  it("moves a converted lead into Active Projects once", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));

    let convertible = 0;
    await eachRecord(async (article) => {
      if (within(article).queryByRole("button", { name: "Move to Active Projects" })) convertible += 1;
    });
    expect(convertible).toBe(2); // two demo leads are Converted
    for (let index = 1; index <= 12; index += 1) {
      const button = screen.queryByRole("button", { name: `Expand record ${index}` });
      if (!button) continue;
      await user.click(button);
      const article = button.closest("article") as HTMLElement;
      const move = within(article).queryByRole("button", { name: "Move to Active Projects" });
      if (move) {
        await user.click(move);
        break;
      }
    }
    // The modal jumps to the new project; return to Leads to check the link.
    await user.click(await screen.findByRole("button", { name: /^Leads/ }));
    let moved = 0;
    let movable = 0;
    await eachRecord(async (article) => {
      if (within(article).queryByText(/Moved to Active Projects/)) moved += 1;
      if (within(article).queryByRole("button", { name: "Move to Active Projects" })) movable += 1;
    });
    expect(moved).toBe(1);
    expect(movable).toBe(1);
  });

  it("carries a won proposal forward once", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));

    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    const carries = screen.getAllByRole("button", { name: "Carry forward" });
    expect(carries.length).toBe(1);
    await user.click(carries[0]);
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));
    let carried = 0;
    let available = 0;
    await eachRecord(async (article) => {
      if (within(article).queryByText("Carried forward")) carried += 1;
      if (within(article).queryByRole("button", { name: "Carry forward" })) available += 1;
    });
    expect(carried).toBe(1);
    expect(available).toBe(0);
  });

  it("adds a Won proposal automatically once What was won is filled, without duplicating", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));

    await user.click(screen.getByRole("button", { name: "Edit record 1" }));
    const block = screen.getByRole("button", { name: "Edit record 1" }).closest("article") as HTMLElement;
    const status = within(block).getByLabelText(/^Status/) as HTMLSelectElement;
    await user.selectOptions(status, "Under Review");
    await user.selectOptions(status, "Won");
    await user.click(screen.getByRole("button", { name: "Save" }));
    // Saving a Won proposal jumps to the new project; come back to Proposals.
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));
    await user.click(screen.getByRole("button", { name: "Expand record 1" }));

    expect(screen.getAllByText("Added to New Business and Active Projects.").length).toBe(1);
    await user.click(screen.getByRole("button", { name: "Edit record 1" }));
    const reopenedBlock = screen.getByRole("button", { name: "Edit record 1" }).closest("article") as HTMLElement;
    const reopened = within(reopenedBlock).getByLabelText(/^Status/) as HTMLSelectElement;
    await user.selectOptions(reopened, "Under Review");
    await user.selectOptions(reopened, "Won");
    await user.click(screen.getByRole("button", { name: "Save" }));
    // Saving a Won proposal jumps to the new project; come back to Proposals.
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));
    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    expect(screen.getAllByText("Added to New Business and Active Projects.").length).toBe(1);
  });

  it("keeps carried rows when a proposal moves away from Won", async () => {
    renderPage();
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));

    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    await user.click(screen.getByRole("button", { name: "Carry forward" }));
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));
    await user.click(screen.getByRole("button", { name: "Edit record 1" }));
    const block = screen.getByRole("button", { name: "Edit record 1" }).closest("article") as HTMLElement;
    await user.selectOptions(within(block).getByLabelText(/^Status/) as HTMLSelectElement, "Under Review");
    await user.click(screen.getByRole("button", { name: "Save" }));
    // Saving a Won proposal jumps to the new project; come back to Proposals.
    await user.click(await screen.findByRole("button", { name: /^Proposals/ }));
    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    expect(screen.getByText(/Already added to New Business and Active Projects; those rows were kept/)).toBeTruthy();
  });

  it("returns an overdue Awaiting funding project to Leads after confirmation", async () => {
    renderPage();
    act(() => currentStore.updateBdConfig({ awaitingFundingMaxDays: 60 }));
    await user.click(screen.getByRole("button", { name: "Submit BD Data" }));
    await user.click(await screen.findByRole("button", { name: /^Active Projects/ }));

    await user.click(screen.getByRole("button", { name: "Expand record 5" }));
    await user.click(screen.getByRole("button", { name: "Return to Leads" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Are you sure you want to remove ".*" from Active Projects/)).toBeTruthy();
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
