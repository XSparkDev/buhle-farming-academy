import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../../../auth/AuthContext";
import { createDemoBdDraft, DEFAULT_BD_CONFIG } from "../../../data/businessDevelopmentSeed";
import { isValidDate, validateBdReport } from "../../../data/businessDevelopmentValidation";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../../../data/DataStoreContext";
import { recordButton } from "../../../test/recordButtons";
import { ToastProvider } from "../../common/ToastContext";
import { BdSubmitDataModal } from "./BdSubmitDataModal";

const TODAY = new Date("2026-12-01T09:00:00");

/** The sample draft with its first project given these report rows. */
function issuesFor(rows: { dueDate: string; submittedDate?: string }[]) {
  const draft = createDemoBdDraft();
  const project = draft.opportunities.opportunities.find((o) => o.reporting)!;
  project.reporting = {
    frequency: "Quarterly",
    dueDates: rows.map((r) => r.dueDate),
    submissions: rows.filter((r) => r.submittedDate).map((r) => ({ dueDate: r.dueDate, submittedDate: r.submittedDate })),
    rows: rows.map((r, i) => ({ id: `r${i}`, reportType: "Progress report", ...r })),
  };
  return validateBdReport(draft, { config: DEFAULT_BD_CONFIG, today: TODAY })
    .issues.filter((issue) => /Report .*date/i.test(issue.field))
    .map((issue) => issue.message);
}

describe("report date rules", () => {
  it("accepts due dates in the future, with no submitted date", () => {
    expect(issuesFor([{ dueDate: "2027-03-31" }, { dueDate: "2027-12-31" }])).toEqual([]);
  });

  it("still needs every due date to be a real date", () => {
    expect(isValidDate("2028-02-29")).toBe(true);
    expect(isValidDate("2027-02-29")).toBe(false);
    expect(isValidDate("31/03/2027")).toBe(false);
    expect(issuesFor([{ dueDate: "2027-02-30" }])).toEqual(["Report due date is not a valid date"]);
    expect(issuesFor([{ dueDate: "" }])[0]).toMatch(/Report due date 1 is required/);
  });

  it("refuses a submitted date in the future, and allows today", () => {
    expect(issuesFor([{ dueDate: "2027-03-31", submittedDate: "2026-12-02" }])).toEqual([
      "Submitted date is in the future",
    ]);
    expect(issuesFor([{ dueDate: "2027-03-31", submittedDate: "2026-12-01" }])).toEqual([]);
    expect(issuesFor([{ dueDate: "2027-03-31", submittedDate: "2026-02-30" }])).toEqual([
      "Submitted date is not a valid date",
    ]);
  });
});

const latest = {} as { store: DataStoreValue };
function Probe() {
  const store = useDataStore();
  useEffect(() => {
    latest.store = store;
  });
  return null;
}
function SignedIn({ children }: { children: ReactNode }) {
  const { user, login } = useAuth();
  useEffect(() => {
    if (!user) login("u9");
  }, [user, login]);
  return <>{children}</>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a quarterly schedule for the next twelve months", () => {
  it("is generated, saved and submitted, with future reports shown as Upcoming", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(TODAY);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DataStoreProvider>
          <AuthProvider>
            <ToastProvider>
              <SignedIn>
                <Probe />
                <BdSubmitDataModal open onClose={() => {}} />
              </SignedIn>
            </ToastProvider>
          </AuthProvider>
        </DataStoreProvider>
      </MemoryRouter>
    );
    await user.click(screen.getByRole("button", { name: /^Active Projects/ }));
    await user.click(recordButton("Edit", 1));
    const card = () => screen.getByRole("button", { name: "Save" }).closest("article") as HTMLElement;

    await user.type(within(card()).getByLabelText(/^First due date/), "2027-01-15");
    await user.type(within(card()).getByLabelText(/^End date/), "2027-12-31");
    await user.click(within(card()).getByRole("button", { name: "Generate schedule" }));
    // The one report already submitted is kept, so the app asks first.
    await user.click(screen.getByRole("button", { name: "Keep them and add the rest" }));

    const stateOfRow = (due: string) => {
      const input = within(card())
        .getAllByLabelText(/^Report \d+ due date$/)
        .find((element) => (element as HTMLInputElement).value === due)!;
      return input.closest("tr")!.children[4].textContent;
    };
    const generated = within(card())
      .getAllByLabelText(/^Report \d+ due date$/)
      .map((element) => (element as HTMLInputElement).value)
      .filter((value) => value.startsWith("2027"));
    expect(generated).toEqual(["2027-01-15", "2027-04-15", "2027-07-15", "2027-10-15"]);
    for (const due of generated) expect(stateOfRow(due), due).toBe("Upcoming");

    await user.click(within(card()).getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

    await user.click(screen.getByRole("button", { name: /Review Submission/ }));
    await screen.findByText(/Review before submitting/);
    const submit = screen.getAllByRole("button", { name: "Submit BD Data" });
    await user.click(submit[submit.length - 1]);
    await screen.findByText("Business Development data submitted");
    await waitFor(() => {
      const sent = latest.store.bdReports.find((r) => r.status === "Submitted")!;
      const rows = sent.opportunities.opportunities.flatMap((o) => o.reporting?.rows ?? []);
      expect(rows.filter((r) => r.dueDate.startsWith("2027") && !r.submittedDate)).toHaveLength(4);
    });
  });
});
