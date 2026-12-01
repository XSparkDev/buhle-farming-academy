import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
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

describe("collapsible Early Warning preview", () => {
  beforeEach(() => sessionStorage.clear());

  const header = () => screen.getByRole("button", { name: /^(Expand|Collapse) Early Warning preview$/ });
  const body = () => document.getElementById(header().getAttribute("aria-controls")!) as HTMLElement;
  const chip = () => screen.getByTestId("preview-summary").textContent;

  it.each(DEPARTMENTS)("starts collapsed with a summary in the %s submission", async (name, Modal) => {
    renderModal(Modal);
    // Alumni opens on the cohort step, which has no KPI to preview.
    if (name === "Alumni") await userEvent.setup().click(screen.getByRole("button", { name: /^Employment/ }));
    expect(screen.getByTestId("early-warning"), name).toBeTruthy();
    expect(header().getAttribute("aria-expanded")).toBe("false");
    expect(body().hidden).toBe(true);
    expect(chip()).toMatch(/^\d+ (critical|emerging|on target|not set|no data)/);
    cleanup();
  });

  it("expands and collapses from the keyboard", async () => {
    const user = userEvent.setup();
    renderModal(BdSubmitDataModal);
    header().focus();
    await user.keyboard("{Enter}");
    expect(header().getAttribute("aria-expanded")).toBe("true");
    expect(body().hidden).toBe(false);
    await user.keyboard(" ");
    expect(header().getAttribute("aria-expanded")).toBe("false");
    expect(body().hidden).toBe(true);
  });

  it("counts what the rows show", () => {
    renderModal(BdSubmitDataModal);
    const shown = within(body()).queryAllByText(/^(Critical|Emerging Risk|On Target|Threshold Not Set|No Data)$/);
    const count = (label: string) => shown.filter((node) => node.textContent === label).length;
    const expected = [
      [count("Critical"), "critical"],
      [count("Emerging Risk"), "emerging"],
      [count("On Target"), "on target"],
      [count("Threshold Not Set"), "not set"],
      [count("No Data"), "no data"],
    ]
      .filter(([n]) => n)
      .map(([n, word]) => `${n} ${word}`)
      .join(" · ");
    expect(shown.length).toBeGreaterThan(1);
    expect(chip()).toBe(expected);
  });

  it("remembers the user's choice when the section is left and reopened", async () => {
    const user = userEvent.setup();
    renderModal(BdSubmitDataModal);
    await user.click(header());
    await user.click(screen.getByRole("button", { name: /^Active Projects/ }));
    expect(header().getAttribute("aria-expanded")).toBe("false");
    await user.click(screen.getByRole("button", { name: /^Leads/ }));
    expect(header().getAttribute("aria-expanded")).toBe("true");
    cleanup();
    renderModal(BdSubmitDataModal);
    expect(header().getAttribute("aria-expanded")).toBe("true");
  });

  it("pins while collapsed, showing only its header, and while expanded", async () => {
    const user = userEvent.setup();
    renderModal(BdSubmitDataModal);
    const preview = screen.getByTestId("early-warning");

    await user.click(screen.getByRole("button", { name: "Float the preview while scrolling" }));
    expect(preview.className).toMatch(/sticky/);
    expect(body().hidden).toBe(true);
    expect(chip()).not.toBe("");

    await user.click(header());
    expect(preview.className).toMatch(/sticky/);
    expect(body().hidden).toBe(false);
    await user.click(screen.getByRole("button", { name: "Stop floating the preview" }));
    expect(preview.className).not.toMatch(/sticky/);
    expect(body().hidden).toBe(false);
  });
});
