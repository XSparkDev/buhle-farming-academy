import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../data/DataStoreContext";
import { ToastProvider } from "../components/common/ToastContext";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { Administration } from "./Administration";
import { blankEnquiryRecord, createBlankMarketingReport } from "../data/marketingSeed";
import type { ReportingFrequency } from "../types";

let currentStore: DataStoreValue;

function StoreProbe() {
  const store = useDataStore();
  useEffect(() => {
    currentStore = store;
  }, [store]);
  return null;
}

function SignInAsAdmin() {
  const { login } = useAuth();
  useEffect(() => {
    login("u9");
  }, [login]);
  return null;
}

/** Renders the page with every section open, as most tests work inside one. */
function renderAdmin() {
  const view = renderCollapsedAdmin();
  fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
  return view;
}

function renderCollapsedAdmin() {
  return render(
    <DataStoreProvider>
      <AuthProvider>
        <SignInAsAdmin />
        <ToastProvider>
          <StoreProbe />
          <Administration />
        </ToastProvider>
      </AuthProvider>
    </DataStoreProvider>
  );
}

function marketingSection(): HTMLElement {
  return screen.getByText(/Marketing Configuration/).closest("section") as HTMLElement;
}

function sectionFor(title: string): HTMLElement {
  return within(marketingSection()).getByText(title).parentElement as HTMLElement;
}

beforeEach(() => {
  currentStore = undefined as unknown as DataStoreValue;
});

describe("Marketing vocabulary administration", () => {
  it("offers add and remove controls for channels, programmes, courses and campaign channels", () => {
    renderAdmin();
    for (const title of [
      "Approved enquiry channels",
      "Approved programmes",
      "Approved courses",
      "Approved campaign channels",
    ]) {
      const section = sectionFor(title);
      expect(within(section).getByRole("button", { name: /Add/ })).toBeTruthy();
      if (title !== "Approved courses") {
        expect(within(section).getAllByRole("button", { name: /^Remove / }).length).toBeGreaterThan(0);
      }
    }
  });

  it("never allows the hard-coded Website form channel to be removed", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const section = sectionFor("Approved enquiry channels");
    await user.click(within(section).getByRole("button", { name: "Remove Website form" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    expect(currentStore.marketingConfig.enquiryChannels).toContain("Website form");
    expect(screen.getByText(/Website form is used to reconcile website enquiries/)).toBeTruthy();
  });

  it("blocks removing a value that saved rows still use", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const report = createBlankMarketingReport({
      cycleId: "cyc-marketing-test",
      reportingPeriod: "September 2026",
      frequency: "Monthly" as ReportingFrequency,
      startDate: "2026-09-01",
      dueDate: "2026-09-30",
    });
    report.enquiries.records = [
      { ...blankEnquiryRecord(), channel: "Phone", dateReceived: "2026-09-02", programmeInterest: "Learnership", status: "New" },
    ];
    act(() => currentStore.saveMarketingDraft(report, "Tester"));

    const section = sectionFor("Approved enquiry channels");
    await user.click(within(section).getByRole("button", { name: "Remove Phone" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    expect(currentStore.marketingConfig.enquiryChannels).toContain("Phone");
    expect(screen.getByText(/Phone is used by saved rows/)).toBeTruthy();
  });

  it("adds a course to the empty course list", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const section = sectionFor("Approved courses");
    await user.click(within(section).getByRole("button", { name: /Add/ }));
    expect(currentStore.marketingConfig.courses).toEqual(["New course"]);
    expect(within(section).getByDisplayValue("New course")).toBeTruthy();
  });
});

describe("Users and access", () => {
  function accessSection(): HTMLElement {
    return screen.getByRole("heading", { name: /Users & Access/ }).closest("section") as HTMLElement;
  }

  it("refuses to deactivate the last active administrator", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const row = within(accessSection()).getByText("System Admin").closest("tr") as HTMLElement;
    await user.click(within(row).getByRole("button", { name: "Deactivate" }));

    expect(await screen.findByText(/last active administrator cannot be deactivated/i)).toBeTruthy();
    expect(currentStore.users.find((u) => u.id === "u9")?.active).not.toBe(false);
  });

  it("refuses to leave a user with no pages at all", async () => {
    const user = userEvent.setup();
    renderAdmin();
    act(() =>
      currentStore.addUser({ id: "u-test", name: "Test User", email: "test@buhle.demo", role: "marketing", access: ["/marketing"], active: true })
    );

    await user.click(within(accessSection()).getByRole("button", { name: "Remove Marketing access from Test User" }));

    expect(await screen.findByText(/needs at least one page of access/i)).toBeTruthy();
    expect(currentStore.users.find((u) => u.id === "u-test")?.access).toEqual(["/marketing"]);
  });

  it("shows access as tags, confirms removal and names the signed-in admin in the log", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const tags = () => within(accessSection()).getByRole("list", { name: "Access for Zamo Shongwe" });
    await user.click(within(tags()).getByRole("button", { name: "Remove Marketing access from Zamo Shongwe" }));
    expect(currentStore.users.find((u) => u.id === "u10")?.access).toContain("/marketing");
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove access" }));

    expect(currentStore.users.find((u) => u.id === "u10")?.access).not.toContain("/marketing");
    const entry = currentStore.auditLog.find((e) => e.summary === "Zamo Shongwe: Marketing revoked")!;
    expect(entry.actor).toBe("System Admin");

    await user.selectOptions(within(accessSection()).getByLabelText("Add access for Zamo Shongwe"), "/marketing");
    expect(currentStore.users.find((u) => u.id === "u10")?.access).toContain("/marketing");
    expect(currentStore.auditLog.some((e) => e.summary === "Zamo Shongwe: Marketing granted")).toBe(true);
  });

  it("logs the admin who is actually signed in, not a fixed name", async () => {
    const user = userEvent.setup();
    renderAdmin();
    act(() => currentStore.updateUser("u9", { name: "Palesa Admin" }));
    await user.selectOptions(within(accessSection()).getByLabelText("Add access for Zinhle"), "/finance");

    expect(currentStore.auditLog.find((e) => e.summary === "Zinhle: Finance granted")?.actor).toBe("Palesa Admin");
  });

  it("adds a user from the form with the role's usual pages", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const form = screen.getByRole("form", { name: "Add user" });
    await user.click(within(form).getByRole("button", { name: "Add user" }));
    expect(within(form).getByRole("alert").textContent).toMatch(/name/);

    await user.type(within(form).getByLabelText("Name"), "Nandi Zulu");
    await user.type(within(form).getByLabelText("Email"), "zinhle@buhle.demo");
    await user.selectOptions(within(form).getByLabelText("Role preset"), "finance");
    await user.click(within(form).getByRole("button", { name: "Add user" }));
    expect(within(form).getByRole("alert").textContent).toMatch(/already exists/);

    await user.clear(within(form).getByLabelText("Email"));
    await user.type(within(form).getByLabelText("Email"), "nandi@buhle.demo");
    await user.click(within(form).getByRole("button", { name: "Add user" }));

    const added = currentStore.users.find((u) => u.email === "nandi@buhle.demo")!;
    expect(added).toMatchObject({ name: "Nandi Zulu", role: "finance", department: "Finance" });
    expect(added.access).toContain("/finance");
    expect(added.access).not.toContain("/marketing");
  });

  it("reactivates a deactivated user", async () => {
    const user = userEvent.setup();
    renderAdmin();
    act(() => currentStore.updateUser("u2", { active: false }));
    const row = within(accessSection()).getByText("Lindiwe Dlamini").closest("tr") as HTMLElement;
    await user.click(within(row).getByRole("button", { name: "Reactivate" }));

    expect(currentStore.users.find((u) => u.id === "u2")?.active).toBe(true);
    expect(currentStore.auditLog.some((e) => e.summary === "Lindiwe Dlamini: reactivated")).toBe(true);
  });

  it("has one users table, not two", () => {
    renderAdmin();
    expect(screen.queryByText("Users & Roles")).toBeNull();
  });

  it("writes an audit entry when a user is deactivated", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const row = within(accessSection()).getByText("Lindiwe Dlamini").closest("tr") as HTMLElement;
    await user.click(within(row).getByRole("button", { name: "Deactivate" }));
    // Nothing happens until it is confirmed.
    expect(currentStore.users.find((u) => u.id === "u2")?.active).not.toBe(false);
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Deactivate user" }));

    await waitFor(() =>
      expect(currentStore.auditLog.some((entry) => entry.summary.includes("Lindiwe Dlamini: deactivated"))).toBe(true)
    );
    expect(currentStore.users.find((u) => u.id === "u2")?.active).toBe(false);
  });
});

describe("Business Development lead vocabularies", () => {
  function list(title: string): HTMLElement {
    return screen.getByText(title).parentElement as HTMLElement;
  }

  it("edits lead statuses and proposal stages but protects the ones the app relies on", () => {
    renderAdmin();
    const statuses = list("Lead statuses");
    for (const locked of ["Proposal", "Converted"]) {
      expect(within(statuses).queryByRole("button", { name: `Remove ${locked}` })).toBeNull();
      expect((within(statuses).getByDisplayValue(locked) as HTMLInputElement).readOnly).toBe(true);
    }
    expect(within(statuses).getByRole("button", { name: "Remove Contacted" })).toBeTruthy();

    const stages = list("Proposal stages");
    expect(within(stages).queryByRole("button", { name: "Remove Won" })).toBeNull();
    expect(within(stages).getByRole("button", { name: "Remove Negotiation" })).toBeTruthy();
  });

  it("keeps a status or stage that saved leads still use", async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.click(within(list("Proposal stages")).getByRole("button", { name: "Remove Under review" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));

    expect(await screen.findByText(/Under review is used by saved leads/)).toBeTruthy();
    expect(currentStore.bdConfig.proposalStages).toContain("Under review");
  });

  it("adds a new proposal stage", async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.click(within(list("Proposal stages")).getByRole("button", { name: "+ Add" }));
    expect(currentStore.bdConfig.proposalStages).toContain("New stage");
  });
});

describe("Administration sections", () => {
  const header = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}`) });

  it("starts with only the users section open", () => {
    renderCollapsedAdmin();
    expect(header("Users & Access").getAttribute("aria-expanded")).toBe("true");
    for (const title of ["Master Data", "KPI Thresholds", "Marketing Configuration", "Audit Log"]) {
      expect(header(title).getAttribute("aria-expanded")).toBe("false");
    }
    expect(screen.queryByRole("button", { name: "Remove Phone" })).toBeNull();
  });

  it("opens and closes one section without touching the others", async () => {
    const user = userEvent.setup();
    renderCollapsedAdmin();
    await user.click(header("Marketing Configuration"));
    expect(screen.getByRole("button", { name: "Remove Phone" })).toBeTruthy();
    expect(header("Users & Access").getAttribute("aria-expanded")).toBe("true");
    await user.click(header("Marketing Configuration"));
    expect(screen.queryByRole("button", { name: "Remove Phone" })).toBeNull();
  });

  it("keeps what was typed when a section is closed and opened again", async () => {
    const user = userEvent.setup();
    renderCollapsedAdmin();
    await user.click(header("KPI Thresholds"));
    const search = () => screen.getByPlaceholderText("Search KPI thresholds") as HTMLInputElement;
    await user.type(search(), "Revenue");
    await user.click(header("KPI Thresholds"));
    await user.click(header("KPI Thresholds"));
    expect(search().value).toBe("Revenue");
  });

  it("expands and collapses everything at once", async () => {
    const user = userEvent.setup();
    renderCollapsedAdmin();
    await user.click(screen.getByRole("button", { name: "Expand all" }));
    expect(header("To Confirm Register").getAttribute("aria-expanded")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(header("Users & Access").getAttribute("aria-expanded")).toBe("false");
  });
});
