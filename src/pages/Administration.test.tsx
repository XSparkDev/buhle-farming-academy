import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../data/DataStoreContext";
import { ToastProvider } from "../components/common/ToastContext";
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

function renderAdmin() {
  return render(
    <ToastProvider>
      <DataStoreProvider>
        <StoreProbe />
        <Administration />
      </DataStoreProvider>
    </ToastProvider>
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
    return screen.getByText(/Users & Access/).closest("section") as HTMLElement;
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
      currentStore.addUser({
        id: "u-test",
        name: "Test User",
        email: "test@buhle.demo",
        role: "marketing",
        access: ["/marketing"],
        active: true,
      })
    );

    const row = within(accessSection()).getByText("Test User").closest("tr") as HTMLElement;
    await user.click(within(row).getByRole("checkbox", { name: "Test User Marketing" }));

    expect(await screen.findByText(/needs at least one page of access/i)).toBeTruthy();
    expect(currentStore.users.find((u) => u.id === "u-test")?.access).toEqual(["/marketing"]);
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
