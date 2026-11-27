import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ComponentType } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../auth/AuthContext";
import { DataStoreProvider } from "../../data/DataStoreContext";
import { generateMarketingSectionCommentary, withGeneratedMarketingCommentary } from "../../data/marketingEngine";
import { createBlankMarketingReport, DEFAULT_MARKETING_CONFIG } from "../../data/marketingSeed";
import { recordButton } from "../../test/recordButtons";
import { ToastProvider } from "../common/ToastContext";
import { BdSubmitDataModal } from "./businessDevelopment/BdSubmitDataModal";
import { OperationsSubmitDataModal } from "./OperationsSubmitDataModal";

type ModalType = ComponentType<{ open: boolean; onClose: () => void }>;

function renderModal(Modal: ModalType, onClose: () => void = () => {}) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <ToastProvider>
          <DataStoreProvider>
            <Modal open onClose={onClose} />
          </DataStoreProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

const summary = () => screen.getByTestId("editable-summary");

describe("editable summary", () => {
  it("reads as text until clicked, then saves or cancels", async () => {
    const user = userEvent.setup();
    renderModal(OperationsSubmitDataModal);
    expect(within(summary()).queryByRole("textbox")).toBeNull();

    await user.click(within(summary()).getByRole("button", { name: "Edit Section commentary" }));
    await user.type(within(summary()).getByRole("textbox"), "Two intakes opened.");
    await user.click(within(summary()).getByRole("button", { name: "Save" }));

    expect(within(summary()).queryByRole("textbox")).toBeNull();
    expect(summary().textContent).toContain("Two intakes opened.");
    expect(document.activeElement).toBe(within(summary()).getByRole("button", { name: "Edit Section commentary" }));

    await user.click(within(summary()).getByRole("button", { name: "Edit Section commentary" }));
    await user.type(within(summary()).getByRole("textbox"), " Dropped text");
    await user.click(within(summary()).getByRole("button", { name: "Cancel" }));
    expect(summary().textContent).not.toContain("Dropped text");
  });

  it("is cancelled by Escape without closing the submission", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderModal(OperationsSubmitDataModal, onClose);
    await user.click(within(summary()).getByRole("button", { name: "Edit Section commentary" }));
    await user.keyboard("{Escape}");

    expect(within(summary()).queryByRole("textbox")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("is saved together with an open record on the way out", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderModal(OperationsSubmitDataModal, onClose);
    await user.click(within(summary()).getByRole("button", { name: "Edit Section commentary" }));
    await user.type(within(summary()).getByRole("textbox"), "Unfinished");
    await user.click(screen.getByRole("button", { name: "Close" }));

    const confirm = screen.getByRole("alertdialog");
    expect(confirm.textContent).toContain("Enrolment summary");
    await user.click(within(confirm).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

describe("preview pin", () => {
  it("stays on when moving to another section", async () => {
    const user = userEvent.setup();
    renderModal(BdSubmitDataModal);
    await user.click(screen.getByRole("button", { name: "Float the preview while scrolling" }));
    await user.click(screen.getByRole("button", { name: /^Active Projects/ }));

    expect(screen.getByTestId("early-warning").className).toMatch(/sticky/);
  });
});

describe("main window accessibility", () => {
  it("is a labelled modal dialog that keeps Tab inside it", async () => {
    const user = userEvent.setup();
    renderModal(OperationsSubmitDataModal);
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const title = document.getElementById(dialog.getAttribute("aria-labelledby") as string);
    expect(title?.textContent).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("returns focus to what opened it", async () => {
    const user = userEvent.setup();
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open it
          </button>
          <OperationsSubmitDataModal open={open} onClose={() => setOpen(false)} />
        </>
      );
    }
    renderModal(Host);
    await user.click(screen.getByRole("button", { name: "Open it" }));
    await user.keyboard("{Escape}");

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open it" })));
  });

  it("ignores the backdrop only while something is being edited", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderModal(OperationsSubmitDataModal, onClose);

    await user.click(within(summary()).getByRole("button", { name: "Edit Section commentary" }));
    await user.click(screen.getByTestId("modal-backdrop"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(within(summary()).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByTestId("modal-backdrop"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

describe("record blocks", () => {
  it("names its buttons after the record and keeps focus on the pencil", async () => {
    const user = userEvent.setup();
    renderModal(BdSubmitDataModal);
    await user.click(screen.getByRole("button", { name: /Add lead/ }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    const toggle = recordButton("Expand", 1);
    expect(toggle.getAttribute("aria-label")).not.toMatch(/record: Record \d/);
    expect(document.getElementById(toggle.getAttribute("aria-controls") as string)).toBeTruthy();

    const pencil = recordButton("Edit", 1);
    await user.click(pencil);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(pencil);
  });

  it("says why Add is disabled", async () => {
    const user = userEvent.setup();
    renderModal(OperationsSubmitDataModal);
    await user.click(await screen.findByRole("button", { name: /Add registration/ }));

    expect((screen.getByRole("button", { name: /Add registration/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Save or cancel the open record first.")).toBeTruthy();
  });
});

describe("Marketing written summaries", () => {
  const blank = () =>
    createBlankMarketingReport({
      cycleId: "c",
      reportingPeriod: "September 2026",
      frequency: DEFAULT_MARKETING_CONFIG.reportingFrequency,
      startDate: "2026-09-01",
      dueDate: "2026-09-20",
    });

  it("says nothing for an empty register", () => {
    expect(generateMarketingSectionCommentary(blank(), "enquiries")).toBe("");
    expect(generateMarketingSectionCommentary(blank(), "campaigns")).toBe("");
  });

  it("summarises the rows without inventing a result", () => {
    const report = blank();
    report.enquiries.records = [
      { id: "e", channel: "Phone", dateReceived: "2026-09-02", programmeInterest: "Learnership", province: "Gauteng", contactVerified: false, status: "New", outcome: "", outcomeDate: "", handledBy: "", notes: "" },
    ];
    report.campaigns.records = [
      { id: "c", name: "Open day", channel: "Radio", status: "Active", startDate: "2026-09-01", endDate: "", budget: 1000, spend: 1500, reach: 400, reachTarget: 1000, notes: "" },
    ];

    expect(generateMarketingSectionCommentary(report, "enquiries")).toBe(
      "1 enquiry recorded (1 from Phone). Most asked about: Learnership (1). No outcomes recorded yet."
    );
    const campaigns = generateMarketingSectionCommentary(report, "campaigns");
    expect(campaigns).toContain("1 campaign (1 active)");
    expect(campaigns).toContain("Over budget: Open day");
  });

  it("fills only the summaries nobody wrote", () => {
    const report = blank();
    report.campaigns.commentary = "My own words";
    report.enquiries.records = [
      { id: "e", channel: "Phone", dateReceived: "2026-09-02", programmeInterest: "Learnership", province: "Gauteng", contactVerified: false, status: "New", outcome: "", outcomeDate: "", handledBy: "", notes: "" },
    ];
    const filled = withGeneratedMarketingCommentary(report);

    expect(filled.campaigns.commentary).toBe("My own words");
    expect(filled.enquiries.commentary).toMatch(/^1 enquiry recorded/);
    expect(report.enquiries.commentary).toBe("");
  });
});
