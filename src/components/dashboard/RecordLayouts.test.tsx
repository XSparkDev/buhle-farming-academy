import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../../auth/AuthContext";
import { DataStoreProvider } from "../../data/DataStoreContext";
import { formatDate, formatIfDate, formatMoney, formatTimestamp } from "../../data/format";
import { createDemoMarketingDraft } from "../../data/marketingDemo";
import { recordButton } from "../../test/recordButtons";
import { ToastProvider } from "../common/ToastContext";
import { AcademySubmitDataModal } from "./AcademySubmitDataModal";
import { AlumniSubmitDataModal } from "./AlumniSubmitDataModal";
import { BdSubmitDataModal } from "./businessDevelopment/BdSubmitDataModal";
import { FarmingSubmitDataModal } from "./FarmingSubmitDataModal";
import { FinanceSubmitDataModal } from "./FinanceSubmitDataModal";
import { HrSubmitDataModal } from "./HrSubmitDataModal";
import { MarketingSubmitDataModal } from "./MarketingSubmitDataModal";
import { OperationsSubmitDataModal } from "./OperationsSubmitDataModal";
import { ReadOnlyFieldGrid } from "./ReadOnlyFieldGrid";

afterEach(cleanup);

type Modal = ComponentType<{ open: boolean; onClose: () => void }>;

function open(Component: Modal) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <ToastProvider>
          <DataStoreProvider initialMarketingReports={[createDemoMarketingDraft()]}>
            <Component open onClose={() => {}} />
          </DataStoreProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

const groupTitles = (card: HTMLElement) => [...card.querySelectorAll("section[aria-label] > h4")].map((h) => h.textContent);
const viewLabels = (card: HTMLElement) => [...card.querySelectorAll("dt")].map((dt) => dt.textContent!);
const field = (card: HTMLElement, label: string) =>
  [...card.querySelectorAll("dt")].find((dt) => dt.textContent === label)!.nextElementSibling!.textContent;
const repeated = (values: string[]) => values.filter((value, index) => values.indexOf(value) !== index);

describe("one date and money format", () => {
  it("writes dates, timestamps and rand the same way everywhere", () => {
    expect(formatDate("2026-09-28")).toBe("2026/09/28");
    expect(formatDate("")).toBe("-");
    expect(formatDate(undefined)).toBe("-");
    expect(formatTimestamp(new Date(2026, 8, 28, 14, 5).toISOString())).toBe("2026/09/28 14:05");
    expect(formatIfDate("2026-09-28")).toBe("2026/09/28");
    expect(formatIfDate("INV-2026-09")).toBe("INV-2026-09");
    expect(formatMoney(250000).replace(/\s/g, " ")).toBe("R 250 000");
    expect(formatMoney(-180000).replace(/\s/g, " ")).toBe("R -180 000");
    expect(formatMoney(0).replace(/\s/g, " ")).toBe("R 0");
    expect(formatMoney(null)).toBe("-");
  });
});

describe("the shared field grid", () => {
  it("shows a dash for an empty value, keeps zero, prints no label twice and puts long text last", () => {
    render(
      <ReadOnlyFieldGrid
        groups={[
          { title: "One", fields: [{ label: "Notes", view: "long" }, { label: "Empty", view: "" }, { label: "Zero", view: 0 }] },
          { title: "Two", fields: [{ label: "Zero", view: 5 }, { label: "Other", view: null }] },
        ]}
      />
    );
    const root = document.body;
    expect(viewLabels(root)).toEqual(["Empty", "Zero", "Notes", "Other"]);
    expect(field(root, "Empty")).toBe("-");
    expect(field(root, "Other")).toBe("-");
    expect(field(root, "Zero")).toBe("0");
    const notes = [...root.querySelectorAll("dt")].find((dt) => dt.textContent === "Notes")!.parentElement!;
    expect(notes.className).toContain("col-span-full");
    expect(root.querySelector("dl")!.className).toContain("grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4");
  });
});

describe("Leads layout", () => {
  it("shows the groups and fields in the documented order, in view and in edit", async () => {
    const user = userEvent.setup();
    open(BdSubmitDataModal);
    await user.click(recordButton("Expand", 1));
    const card = recordButton("Collapse", 1).closest("article")!;

    expect(groupTitles(card)).toEqual(
      groupTitles(card).includes("Proposal")
        ? ["Details", "Follow-up", "Proposal", "Record"]
        : ["Details", "Follow-up", "Record"]
    );
    const labels = viewLabels(card);
    expect(labels.slice(0, 8)).toEqual([
      "Organisation", "Contact person", "Source", "Estimated value",
      "Status", "Next action", "Next action date", "Owner",
    ]);
    expect(labels.slice(-4)).toEqual(["Date received", "Created", "Updated", "Note"]);
    expect(repeated(labels)).toEqual([]);
    expect(field(card, "Date received")).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
    expect(field(card, "Estimated value")).toMatch(/^R\s\d[\d\s]*$/);

    await user.click(recordButton("Edit", 1));
    const editing = screen.getByRole("button", { name: "Save" }).closest("article")!;
    expect(groupTitles(editing).filter((t) => t !== "Proposal")).toEqual(["Details", "Follow-up", "Record"]);
  });
});

describe("Operations enrolment layout", () => {
  it("uses its groups in order and a dash for what was not entered", async () => {
    const user = userEvent.setup();
    open(OperationsSubmitDataModal);
    await user.click(await screen.findByRole("button", { name: /Add registration/ }));
    const card = screen.getByRole("button", { name: "Save" }).closest("article")!;
    expect(groupTitles(card)).toEqual(["Details", "Progress"]);
    await user.type(within(card).getByLabelText(/^Learner/), "Thandi M");
    await user.type(within(card).getByLabelText(/^Registration date/), "2026-07-01");
    for (const select of within(card).getAllByRole("combobox")) {
      const choice = select as HTMLSelectElement;
      if (!choice.value && choice.options.length > 1) await user.selectOptions(choice, choice.options[1].value);
    }
    for (const box of within(card).getAllByRole("textbox")) {
      if (!(box as HTMLInputElement).value) await user.type(box, "Cohort A");
    }
    await user.click(within(card).getByRole("button", { name: "Save" }));
    const saved = document.querySelector("[data-record-id]") as HTMLElement;
    if (!saved.querySelector("dl")) await user.click(recordButton("Expand", 1));
    expect(groupTitles(saved)).toEqual(["Details", "Progress", "Record"]);
    expect(field(saved, "Registration date")).toBe("2026/07/01");
    expect(viewLabels(saved).slice(0, 4)).toEqual(["Learner", "Course", "Cohort", "Funding source"]);
    expect(repeated(viewLabels(saved))).toEqual([]);
    expect(screen.getByTestId("record-header").textContent).toContain("Learner");
  });
});

const WINDOWS: [string, Modal, number][] = [
  ["Business Development", BdSubmitDataModal, 2],
  ["Marketing", MarketingSubmitDataModal, 3],
  ["Finance", FinanceSubmitDataModal, 5],
  ["Human Resources", HrSubmitDataModal, 5],
  ["Operations", OperationsSubmitDataModal, 7],
  ["Farmer Support", FarmingSubmitDataModal, 7],
  ["Academy", AcademySubmitDataModal, 4],
  ["Alumni", AlumniSubmitDataModal, 7],
];

/** The step buttons across the top of a submission window. */
const steps = () =>
  [...screen.getByRole("dialog").querySelectorAll<HTMLButtonElement>("button.rounded-full.border")].filter((b) =>
    /(Complete|Incomplete|Attention Required|No Data|Not Yet Available|Not Applicable|Optional)$/.test(b.textContent ?? "")
  );

const ADD = /^(\+ )?Add (?!report row|contact)/;
const addButtons = () =>
  within(screen.getByRole("dialog")).queryAllByRole("button", { name: ADD }) as HTMLButtonElement[];

/** What must never be on screen: a stored-format date, or rand without its space. */
const leftovers = () => {
  const text = screen.getByRole("dialog").textContent ?? "";
  return [...(text.match(/\b20\d\d-\d\d-\d\d\b/g) ?? []), ...(text.match(/\bR\d[\d\s,]{2,}/g) ?? [])];
};

describe("every register", () => {
  it.each(WINDOWS)("groups every %s record, with no field twice and no old formats", (name, Component, registers) => {
    open(Component);
    const visited = new Set<string>();
    const names = steps().map((b) => b.textContent!);
    expect(names.length, name).toBeGreaterThan(1);

    for (let index = 0; index < names.length; index += 1) {
      fireEvent.click(steps()[index]);

      // The expanded view of whatever sample records the step has.
      const expand = screen.queryAllByRole("button", { name: /^Expand record: / }).length;
      for (let row = 0; row < expand; row += 1) {
        const toggle = screen.queryAllByRole("button", { name: /^(Expand|Collapse) record: / })[row];
        if (toggle.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
        const card = toggle.closest("article")!;
        expect(groupTitles(card), names[index]).not.toContain("More");
        expect(groupTitles(card).at(-1), names[index]).toBe("Record");
        expect(repeated(viewLabels(card)), names[index]).toEqual([]);
        expect(leftovers(), names[index]).toEqual([]);
      }

      // The edit form of every register on the step.
      for (let a = 0; a < addButtons().length; a += 1) {
        const add = addButtons()[a];
        if (add.disabled) continue;
        const label = add.textContent!.replace(/^\+ /, "");
        fireEvent.click(add);
        const save = screen.queryByRole("button", { name: "Save" });
        if (!save) continue;
        const card = save.closest("article")!;
        visited.add(`${names[index]}:${label}`);
        const titles = groupTitles(card);
        expect(titles.length, label).toBeGreaterThan(0);
        expect(titles, label).not.toContain("More");
        const labels = [...card.querySelectorAll("section[aria-label] > div.grid > div > label > span:first-child")].map((s) => s.textContent!);
        expect(repeated(labels.filter(Boolean)), label).toEqual([]);
        fireEvent.click(within(card).getByRole("button", { name: "Cancel" }));
      }
    }
    expect([...visited].length, [...visited].join(", ")).toBe(registers);
  });
});

describe("campaign cards", () => {
  const LABELS = ["Channel", "Status", "Start", "End", "Budget", "Spend", "Reach"];

  async function openCampaigns() {
    const user = userEvent.setup();
    open(MarketingSubmitDataModal);
    await user.click(screen.getByRole("button", { name: /^Campaigns/ }));
    return user;
  }

  it("labels the same fields in the same order on every closed card", async () => {
    await openCampaigns();
    const cards = screen.getAllByTestId("campaign-card");
    expect(cards.length).toBeGreaterThan(1);
    for (const card of cards) {
      const row = within(card).getByTestId("campaign-fields");
      expect(viewLabels(row)).toEqual(LABELS);
      expect(row.className).toContain("grid-cols-2");
      expect(row.className).toContain("sm:grid-cols-4");
      expect(field(row, "Start")).toMatch(/^(\d{4}\/\d{2}\/\d{2}|-)$/);
      expect(field(row, "Budget")).toMatch(/^(R\s[\d\s]+|-)$/);
    }
    const heading = within(cards[0]).getByTestId("campaign-fields").querySelector("dt")!.className;
    expect(heading).toContain("uppercase");
    expect(leftovers()).toEqual([]);
  });

  it("shows each status once, and drops the row while the card is open", async () => {
    const user = await openCampaigns();
    const card = screen.getAllByTestId("campaign-card")[0];
    const status = field(within(card).getByTestId("campaign-fields"), "Status")!;
    expect(within(card).getAllByText(status)).toHaveLength(1);
    await user.click(within(card).getByRole("button", { name: /^Expand record: / }));
    expect(within(card).queryByTestId("campaign-fields")).toBeNull();
    expect(repeated(viewLabels(card))).toEqual([]);
  });
});

