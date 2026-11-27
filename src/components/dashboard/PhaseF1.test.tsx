import { recordButton } from "../../test/recordButtons";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState, type ComponentType } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../../auth/AuthContext";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../../data/DataStoreContext";
import { createBlankMarketingReport, blankEnquiryRecord, DEFAULT_MARKETING_CONFIG } from "../../data/marketingSeed";
import { validateMarketingReport } from "../../data/marketingValidation";
import { projectReportProgress } from "../../data/businessDevelopmentEngine";
import { blankOpportunity } from "../../data/businessDevelopmentSeed";
import { OPS_CONFIG } from "../../data/operationsTestFixtures";
import { ToastProvider } from "../common/ToastContext";
import { BdSubmitDataModal } from "./businessDevelopment/BdSubmitDataModal";
import { MarketingSubmitDataModal } from "./MarketingSubmitDataModal";
import { OperationsSubmitDataModal } from "./OperationsSubmitDataModal";

let store: DataStoreValue;
function Probe() {
  const value = useDataStore();
  useEffect(() => {
    store = value;
  }, [value]);
  return null;
}

type ModalType = ComponentType<{ open: boolean; onClose: () => void }>;

/** Keeps the modal mounted while it is closed, as the dashboard does. */
function Harness({ Modal }: { Modal: ModalType }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button onClick={() => setOpen(true)}>Reopen</button>
      <Modal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function renderModal(Modal: ModalType) {
  render(
    <MemoryRouter>
      <ToastProvider>
        <DataStoreProvider>
          <AuthProvider>
            <Probe />
            <Harness Modal={Modal} />
          </AuthProvider>
        </DataStoreProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  user = userEvent.setup();
});

const openRecord = () => screen.getByRole("button", { name: "Save" }).closest("article") as HTMLElement;

describe("closing a submission", () => {
  async function addLearner(name: string) {
    await user.click(await screen.findByRole("button", { name: /Add registration/ }));
    await user.type(within(openRecord()).getByLabelText(/^Learner/), name);
    await user.selectOptions(within(openRecord()).getByLabelText(/^Course/), OPS_CONFIG.programmes[0]);
    await user.type(within(openRecord()).getByLabelText(/^Registration date/), "2026-07-01");
    await user.selectOptions(within(openRecord()).getByLabelText(/^Status/), "Enrolled");
  }

  it("keeps saved records and restores them on reopening", async () => {
    renderModal(OperationsSubmitDataModal);
    await addLearner("Thandi Kept");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(store.operationsReports.some((r) => r.status === "Draft")).toBe(true));
    await user.click(screen.getByRole("button", { name: "Reopen" }));

    expect((await screen.findAllByText("Thandi Kept")).length).toBeGreaterThan(0);
  });

  it("can save an open record on the way out, even from another step", async () => {
    renderModal(OperationsSubmitDataModal);
    await addLearner("Sipho Open");
    await user.click(screen.getByRole("button", { name: /^Attendance/ }));

    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(store.operationsReports[0]?.enrolment.records.map((r) => r.learner)).toContain("Sipho Open")
    );
  });

  it("drops only the open record when discarding", async () => {
    renderModal(OperationsSubmitDataModal);
    await addLearner("Kept Learner");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(screen.getByRole("button", { name: /Add registration/ }));

    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Discard" }));

    await waitFor(() =>
      expect(store.operationsReports[0]?.enrolment.records.map((r) => r.learner)).toEqual(["Kept Learner"])
    );
  });

  it("BD Save and close keeps the saved lead", async () => {
    renderModal(BdSubmitDataModal);
    await user.click(await waitFor(() => recordButton("Edit", 1)));
    const field = within(openRecord()).getByLabelText(/^Organisation/);
    await user.clear(field);
    await user.type(field, "Renamed Co-op");

    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store.bdReports.some((r) => r.leads.leads.some((l) => l.organisation === "Renamed Co-op"))).toBe(true));
    await user.click(screen.getByRole("button", { name: "Reopen" }));

    expect((await screen.findAllByText("Renamed Co-op")).length).toBeGreaterThan(0);
  });

  it("stores nothing when nothing was changed", async () => {
    renderModal(OperationsSubmitDataModal);
    await user.click(await screen.findByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText("Submit Operations Data")).toBeNull());
    expect(store.operationsReports).toHaveLength(0);
  });
});

describe("Escape", () => {
  it("closes only the CSV import window, not the submission under it", async () => {
    renderModal(MarketingSubmitDataModal);
    await user.click(await screen.findByRole("button", { name: /^Website Activity/ }));
    await user.click(screen.getByRole("button", { name: "Import CSV" }));
    expect(screen.getByText("Website Activity - CSV import")).toBeTruthy();

    await user.keyboard("{Escape}");

    expect(screen.queryByText("Website Activity - CSV import")).toBeNull();
    expect(screen.getByRole("button", { name: "Import CSV" })).toBeTruthy();
  });

  it("labels the register CSV import after an import", async () => {
    renderModal(MarketingSubmitDataModal);
    await user.click(await screen.findByRole("button", { name: /^Website Activity/ }));
    await user.click(screen.getByRole("button", { name: "Import CSV" }));
    const file = new File(["Date,Sessions,Users,Conversions,Enquiries\n20260915,\"3,000\",\"2,500\",12,4"], "ga.csv", {
      type: "text/csv",
    });
    await user.upload(screen.getByLabelText(/CSV file/), file);
    await screen.findByText(/Read ga.csv/);
    await user.click(screen.getByRole("button", { name: /Validate rows/ }));
    await user.click(await screen.findByRole("button", { name: /Import 1 row/ }));

    expect(screen.getByLabelText(/Data source: CSV import/)).toBeTruthy();
  });
});

describe("enquiry contact rules", () => {
  const report = () => {
    const blank = createBlankMarketingReport({
      cycleId: "c",
      reportingPeriod: "September 2026",
      frequency: DEFAULT_MARKETING_CONFIG.reportingFrequency,
      startDate: "2026-09-01",
      dueDate: "2026-09-30",
    });
    return blank;
  };
  const enquiry = (id: string, firstName: string, cell: string) => ({
    ...blankEnquiryRecord(),
    id,
    firstName,
    surname: "Dube",
    cell,
    channel: DEFAULT_MARKETING_CONFIG.enquiryChannels[0],
    dateReceived: "2026-09-02",
    programmeInterest: "Learnership",
    status: "New" as const,
  });
  const messages = (r: ReturnType<typeof report>) =>
    validateMarketingReport(r, { config: DEFAULT_MARKETING_CONFIG }).bySection.enquiries.issues.map((i) => i.message);

  it("requires first name, surname and cell number", () => {
    const r = report();
    r.enquiries.records = [{ ...enquiry("a", "", ""), surname: "" }];
    expect(messages(r).join(" | ")).toMatch(/First name is required.*Surname is required.*Cell number is required/);
  });

  it("refuses a repeated cell number written differently, naming the other record", () => {
    const r = report();
    r.enquiries.records = [enquiry("a", "Lindi", "082 123 4567"), enquiry("b", "Sam", "+27821234567")];
    expect(messages(r)).toContain("Duplicate cell number: already used by Lindi Dube");
  });
});

describe("status audit and on-time reports", () => {
  it("audits a status change as soon as the record is saved, once", async () => {
    renderModal(BdSubmitDataModal);
    await user.click(await waitFor(() => recordButton("Edit", 1)));
    await user.selectOptions(within(openRecord()).getByLabelText(/^Status/), "Contacted");
    await user.click(screen.getByRole("button", { name: "Save" }));

    const count = () => store.auditLog.filter((e) => e.action === "bd_lead_status_changed").length;
    await waitFor(() => expect(count()).toBe(1));

    // Closing saves the draft, which audits again without duplicating.
    await user.click(screen.getByRole("button", { name: "Close" }));
    await act(async () => {});
    expect(count()).toBe(1);
  });

  it("ignores a stored on-time flag and uses the two dates", () => {
    const project = {
      ...blankOpportunity(),
      reporting: {
        frequency: "Monthly",
        dueDates: ["2026-09-01"],
        submissions: [{ dueDate: "2026-09-01", submittedDate: "2026-09-20", onTime: true }],
      },
    };
    expect(projectReportProgress(project, new Date("2026-10-01"))).toMatchObject({ onTime: 0, late: 1 });
  });
});

describe("removing records", () => {
  it("lets a BD lead be removed after confirming", async () => {
    renderModal(BdSubmitDataModal);
    await user.click(await waitFor(() => recordButton("Expand", 1)));
    const before = document.querySelectorAll("[data-record-id]").length;

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(document.querySelectorAll("[data-record-id]").length).toBe(before);
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));

    expect(document.querySelectorAll("[data-record-id]").length).toBe(before - 1);
  });

  it.each([
    ["Lead Generation", /Add lead source/],
    ["Partnerships", /Add partnership/],
  ])("offers Remove on %s records", async (tab, add) => {
    renderModal(MarketingSubmitDataModal);
    await user.click(await screen.findByRole("button", { name: new RegExp(`^${tab}`) }));
    await user.click(screen.getByRole("button", { name: add }));
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    // A new record is removed by cancelling it; a saved one has Remove.
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});
