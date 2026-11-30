import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../../auth/AuthContext";
import { DataStoreProvider } from "../../data/DataStoreContext";
import { ToastProvider } from "../common/ToastContext";
import { AcademySubmitDataModal } from "./AcademySubmitDataModal";
import { AlumniSubmitDataModal } from "./AlumniSubmitDataModal";
import { BdSubmitDataModal } from "./businessDevelopment/BdSubmitDataModal";
import { FarmingSubmitDataModal } from "./FarmingSubmitDataModal";
import { FinanceSubmitDataModal } from "./FinanceSubmitDataModal";
import { HrSubmitDataModal } from "./HrSubmitDataModal";
import { MarketingSubmitDataModal } from "./MarketingSubmitDataModal";
import { OperationsSubmitDataModal } from "./OperationsSubmitDataModal";

const REMOVED_ROWS = [
  "KPI status",
  "Department Health",
  "Headline KPI",
  "Risk Pulse",
  "Corrective Actions",
  "Early Warning preview",
];

function renderModal(Modal: ComponentType<{ open: boolean; onClose: () => void }>) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <ToastProvider>
          <DataStoreProvider>
            <Modal open onClose={() => {}} />
          </DataStoreProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

const DEPARTMENTS: [string, ComponentType<{ open: boolean; onClose: () => void }>][] = [
  ["Business Development", BdSubmitDataModal],
  ["Marketing", MarketingSubmitDataModal],
  ["Finance", FinanceSubmitDataModal],
  ["Human Resources", HrSubmitDataModal],
  ["Operations", OperationsSubmitDataModal],
  ["Farmer Support", FarmingSubmitDataModal],
  ["Academy", AcademySubmitDataModal],
  ["Alumni", AlumniSubmitDataModal],
];

describe("submission section panel", () => {
  it.each(DEPARTMENTS)("shows Section figures only in the %s submission", async (name, Modal) => {
    const user = userEvent.setup();
    renderModal(Modal);
    // HR opens on Attendance, which derives no figures, so it has no panel.
    if (name === "Human Resources") {
      expect(screen.queryByTestId("section-panel")).toBeNull();
      await user.click(screen.getByRole("button", { name: /^Leave/ }));
    }
    expect(screen.getByRole("button", { name: "Collapse Section figures" })).toBeTruthy();
    for (const row of REMOVED_ROWS) {
      expect(screen.queryByRole("button", { name: new RegExp(`^(Expand|Collapse) ${row}$`) })).toBeNull();
    }
    cleanup();
  });

  it("orders each section: figures, preview, summary, then the record list last", () => {
    renderModal(BdSubmitDataModal);

    const order = [
      screen.getByTestId("section-panel"),
      screen.getByTestId("early-warning"),
      screen.getByTestId("editable-summary"),
      screen.getByText("Lead register"),
    ];
    const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    for (let i = 1; i < order.length; i++) expect(follows(order[i - 1], order[i])).toBe(true);
  });
});

describe("open record safety in a submission", () => {
  it("keeps an open record across steps, and asks before closing would lose it", async () => {
    const user = userEvent.setup();
    renderModal(OperationsSubmitDataModal);

    await user.click(await screen.findByRole("button", { name: /Add registration/ }));
    await user.type(screen.getByRole("textbox", { name: /^Learner/ }), "Thandi");

    await user.click(screen.getByRole("button", { name: /^Attendance/ }));
    await user.click(screen.getByRole("button", { name: /^Enrolment/ }));
    expect((screen.getByRole("textbox", { name: /^Learner/ }) as HTMLInputElement).value).toBe("Thandi");

    await user.click(screen.getByRole("button", { name: "Close" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toMatch(/save the open record before closing/);
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("lets Escape cancel the open record without closing the submission", async () => {
    const user = userEvent.setup();
    renderModal(OperationsSubmitDataModal);

    await user.click(await screen.findByRole("button", { name: /Add registration/ }));
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.getByRole("button", { name: /Add registration/ })).toBeTruthy();
  });
});

describe("adding a record", () => {
  it.each([
    ["BD", BdSubmitDataModal, /Add lead/, /Search organisation or contact/],
    ["Operations", OperationsSubmitDataModal, /Add registration/, /Search records/],
  ] as const)("puts the new %s record first, even while a search is active", async (_name, Modal, add, search) => {
    const user = userEvent.setup();
    renderModal(Modal);

    await user.type(await screen.findByRole("searchbox", { name: search }), "no-such-record");
    await user.click(screen.getByRole("button", { name: add }));

    const first = document.querySelector("[data-record-id]") as HTMLElement;
    expect(first.textContent).toMatch(/Save/);
    expect((screen.getByRole("searchbox", { name: search }) as HTMLInputElement).value).toBe("");
  });
});

describe("a new block", () => {
  it("is scrolled into view as soon as it is added", async () => {
    const scrolled: string[] = [];
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.dataset.recordId ?? "");
    };
    try {
      const user = userEvent.setup();
      renderModal(OperationsSubmitDataModal);
      await user.click(await screen.findByRole("button", { name: /Add registration/ }));
      const added = (document.querySelector("[data-record-id]") as HTMLElement).dataset.recordId;
      expect(scrolled).toContain(added);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });
});

describe("Early Warning preview", () => {
  it("sits below the figures, above the summary, and floats only when switched on", async () => {
    const user = userEvent.setup();
    renderModal(BdSubmitDataModal);

    const figures = screen.getByTestId("section-panel");
    const preview = screen.getByTestId("early-warning");
    const summary = screen.getByTestId("editable-summary");
    expect(figures.nextElementSibling).toBe(preview);
    expect(preview.nextElementSibling).toBe(summary);
    expect(preview.textContent).toMatch(/Early Warning preview/);
    expect(preview.className).not.toMatch(/sticky/);

    await user.click(screen.getByRole("button", { name: "Float the preview while scrolling" }));
    expect(preview.className).toMatch(/sticky/);

    await user.click(screen.getByRole("button", { name: "Stop floating the preview" }));
    expect(preview.className).not.toMatch(/sticky/);
  });
});
