import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../../../auth/AuthContext";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../../../data/DataStoreContext";
import { recordButton } from "../../../test/recordButtons";
import { ToastProvider } from "../../common/ToastContext";
import { BdSubmitDataModal } from "./BdSubmitDataModal";
import { QUICK_SUBMIT_UNDO_MS } from "./quickSubmit";
import { ReportsDueStrip } from "./ReportsDueStrip";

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

/** The sample project report is due 2026/10/05. Only the date is faked. */
async function openProjects(now = "2026-10-01T10:15:00") {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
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
  return user;
}

const strip = () => screen.getByTestId("reports-due");
const quickButton = () => within(strip()).getByRole("button", { name: /^Quick submit Progress report for Thornhill/ });
const reportAudit = () => latest.store.auditLog.filter((e) => e.action.startsWith("bd_report_") && e.action !== "bd_report_submitted");
const toastText = () => screen.getByText(/^Report submitted: /).textContent;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Quick submit feedback", () => {
  it("confirms an on-time report and shows it as submitted on time", async () => {
    const user = await openProjects();
    await user.click(quickButton());
    expect(toastText()).toBe(
      "Report submitted: Thornhill training contract, Progress report (Quarterly, Oct 2026), 2026/10/01 10:15"
    );
    await user.click(recordButton("Expand", 1));
    expect(screen.getByText("2 of 2 reports submitted", { selector: "span" })).toBeTruthy();
    await user.click(recordButton("Edit", 1));
    expect(screen.getAllByText("Submitted on time").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("Submitted late")).toBeNull();
  });

  it("says when it was late and shows it as submitted late", async () => {
    const user = await openProjects("2026-12-01T09:05:00");
    await user.click(quickButton());
    expect(toastText()).toBe(
      "Report submitted: Thornhill training contract, Progress report (Quarterly, Oct 2026), 2026/12/01 09:05 (late)"
    );
    await user.click(recordButton("Edit", 1));
    expect(screen.getByText("Submitted late")).toBeTruthy();
  });

  it("is seen above the open window", async () => {
    const user = await openProjects();
    await user.click(quickButton());
    const region = screen.getByText(/^Report submitted: /).closest("[data-toast-region]") as HTMLElement;
    expect(region.className).toContain("z-[100]");
    expect(screen.getByRole("dialog").parentElement!.className).toContain("z-50");
  });

  it("updates the counts at once, shows Done on a disabled button, then removes the row", async () => {
    const user = await openProjects("2026-12-01T09:05:00");
    expect(strip().textContent).toMatch(/1 to submit · 1 overdue/);
    await user.click(quickButton());
    expect(strip().textContent).toMatch(/0 to submit · 0 overdue/);
    const done = quickButton() as HTMLButtonElement;
    expect(done.disabled).toBe(true);
    expect(done.textContent).toBe("Done ✓");
    await waitFor(() => expect(within(strip()).queryByRole("listitem")).toBeNull(), { timeout: 3000 });
    expect(within(strip()).getByText("All reports are up to date")).toBeTruthy();
  });

  it("offers Undo for about eight seconds, and Undo restores the report", async () => {
    expect(QUICK_SUBMIT_UNDO_MS).toBe(8000);
    const user = await openProjects();
    await user.click(quickButton());
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(strip().textContent).toMatch(/1 to submit/);
    expect((quickButton() as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(/^Report submitted: /)).toBeNull();
    await user.click(recordButton("Expand", 1));
    expect(screen.getByText("1 of 2 reports submitted", { selector: "span" })).toBeTruthy();
  });

  it("does not undo a date that was changed by hand afterwards", async () => {
    const user = await openProjects("2026-10-09T10:15:00");
    await user.click(quickButton());
    await user.click(recordButton("Edit", 1));
    const date = screen.getByLabelText("Report 2 submitted on");
    await user.clear(date);
    await user.type(date, "2026-10-03");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText(/so it was not undone/)).toBeTruthy();
    expect(strip().textContent).toMatch(/0 to submit/);
    expect(reportAudit().map((e) => e.action)).toEqual(["bd_report_quick_submitted", "bd_report_date_entered"]);
  });
});

describe("report audit entries", () => {
  it("writes one entry for a Quick submit and one for its Undo", async () => {
    const user = await openProjects("2026-12-01T09:05:00");
    await user.click(quickButton());
    expect(reportAudit()).toHaveLength(1);
    const [entry] = reportAudit();
    expect(entry.actor).toBe(latest.store.users.find((u) => u.id === "u9")!.name);
    expect(entry.action).toBe("bd_report_quick_submitted");
    expect(entry.summary).toBe(
      "Report quick-submitted: Thornhill training contract, Progress report (Quarterly, Oct 2026). Due 2026/10/05, submitted 2026/12/01 09:05, late."
    );
    expect(entry.details).toMatchObject({
      action: "Report quick-submitted",
      project: "Thornhill training contract",
      dueDate: "2026-10-05",
      submittedDate: "2026-12-01",
      timing: "Late",
    });

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(reportAudit()).toHaveLength(2);
    expect(reportAudit()[1].details).toMatchObject({ action: "Report quick-submit undone" });
    expect(reportAudit()[1].summary).toMatch(/^Report quick-submit undone: Thornhill training contract/);
  });

  it("never writes the same action twice", async () => {
    await openProjects();
    const event = {
      kind: "quick" as const, projectId: "p", projectName: "P", rowId: "r", reportType: "Progress report",
      period: "Quarterly", dueDate: "2026-10-05", submittedDate: "2026-10-01", at: "2026-10-01T08:00:00.000Z",
    };
    act(() => {
      latest.store.recordReportAudit(event, "A");
      latest.store.recordReportAudit(event, "A");
    });
    await waitFor(() => expect(reportAudit()).toHaveLength(1));
  });

  it("audits a date typed into the report table once, when the record is saved", async () => {
    const user = await openProjects("2026-12-01T09:05:00");
    await user.click(recordButton("Edit", 1));
    await user.type(screen.getByLabelText("Report 2 submitted on"), "2026-10-08");
    expect(reportAudit()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(reportAudit()).toHaveLength(1);
    expect(reportAudit()[0].summary).toMatch(
      /^Report submitted date entered: Thornhill .*Due 2026\/10\/05, submitted 2026\/10\/08 \(entered 2026\/12\/01 09:05\), late\.$/
    );
    await user.click(recordButton("Edit", 1));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(reportAudit()).toHaveLength(1);
  });

  it("writes nothing for a typed date that is cancelled", async () => {
    const user = await openProjects();
    await user.click(recordButton("Edit", 1));
    await user.type(screen.getByLabelText("Report 2 submitted on"), "2026-10-02");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(reportAudit()).toHaveLength(0);
  });

  it("writes one entry when the project is open for editing during a Quick submit", async () => {
    const user = await openProjects();
    await user.click(recordButton("Edit", 1));
    await user.click(quickButton());
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(reportAudit().map((e) => e.action)).toEqual(["bd_report_quick_submitted"]);
    expect(strip().textContent).toMatch(/0 to submit/);
  });
});

describe("nothing due", () => {
  it("says all reports are up to date instead of disappearing", () => {
    render(<ReportsDueStrip projects={[]} onQuickSubmit={() => {}} />);
    expect(screen.getByRole("heading", { name: "Reports due" })).toBeTruthy();
    expect(screen.getByText("All reports are up to date")).toBeTruthy();
    expect(screen.getByText(/0 to submit/)).toBeTruthy();
  });
});

describe("Undo from the keyboard", () => {
  const undo = () => screen.getByRole("button", { name: "Undo" });
  const dialog = () => screen.getByRole("dialog");

  async function quickSubmitByKeyboard() {
    const user = await openProjects();
    quickButton().focus();
    await user.keyboard("{Enter}");
    return user;
  }

  it("is one Tab away after a Quick submit, and Enter takes it", async () => {
    const user = await quickSubmitByKeyboard();
    expect(document.activeElement).toBe(strip());
    await user.tab();
    expect(document.activeElement).toBe(undo());
    await user.keyboard("{Enter}");
    expect(strip().textContent).toMatch(/1 to submit/);
    // Focus goes back to where it was, still inside the open window.
    await waitFor(() => expect(document.activeElement).toBe(strip()));
    expect(reportAudit().map((e) => e.action)).toEqual([
      "bd_report_quick_submitted",
      "bd_report_quick_submit_undone",
    ]);
  });

  it("lets Tab and Shift+Tab move through the confirmation and back into the window", async () => {
    const user = await quickSubmitByKeyboard();
    await user.tab();
    await user.tab();
    const close = screen.getByRole("button", { name: "Dismiss notification" });
    expect(document.activeElement).toBe(close);
    await user.tab();
    expect(dialog().contains(document.activeElement)).toBe(true);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(close);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(undo());
    await user.tab({ shift: true });
    expect(dialog().contains(document.activeElement)).toBe(true);
  });

  it("returns focus when the confirmation is closed instead", async () => {
    const user = await quickSubmitByKeyboard();
    await user.tab();
    await user.tab();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(document.activeElement).toBe(strip()));
    expect(strip().textContent).toMatch(/0 to submit/);
  });

  it("announces a success as a status and a refusal as an alert", async () => {
    const user = await openProjects("2026-10-09T10:15:00");
    await user.click(quickButton());
    expect(screen.getByText(/^Report submitted: /).closest("[data-toast-id]")!.getAttribute("role")).toBe("status");
    await user.click(recordButton("Edit", 1));
    const date = screen.getByLabelText("Report 2 submitted on");
    await user.clear(date);
    await user.type(date, "2026-10-03");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(undo());
    expect(screen.getByText(/so it was not undone/).closest("[data-toast-id]")!.getAttribute("role")).toBe("alert");
  });
});
