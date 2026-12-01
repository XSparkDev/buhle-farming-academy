import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { AuthProvider, useAuth } from "../../auth/AuthContext";
import { departmentFilter, userCanAccess } from "../../auth/permissions";
import { userFromProfile } from "../../auth/profileUser";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../../data/DataStoreContext";
import { createDemoMarketingDraft } from "../../data/marketingDemo";
import { parseCsvNumber, suggestCsvMapping, buildCsvPreview } from "../../data/csvRegister";
import { parseCsv } from "../../data/csv";
import { websiteCsvSpec } from "../../data/marketingCsv";
import type { Department } from "../../types";
import { recordButton } from "../../test/recordButtons";
import { ToastProvider } from "../common/ToastContext";
import { DepartmentDashboard } from "./DepartmentDashboard";

afterEach(cleanup);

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

function openDepartment(department: Department) {
  render(
    <MemoryRouter>
      <DataStoreProvider initialMarketingReports={[createDemoMarketingDraft()]}>
        <AuthProvider>
          <ToastProvider>
            <SignedIn>
              <Probe />
              <DepartmentDashboard department={department} description="" />
            </SignedIn>
          </ToastProvider>
        </AuthProvider>
      </DataStoreProvider>
    </MemoryRouter>
  );
}

const SUBMIT = /^Submit( (HR|Finance|Academy|Alumni|BD))? Data$/;
const openWindow = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getAllByRole("button", { name: SUBMIT })[0]);
  return screen.getByRole("dialog");
};
const closeWindow = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
};

describe("1. closing a submission window keeps what was saved", () => {
  const departments: [Department, RegExp | null][] = [
    ["Finance", null],
    ["Operations", null],
    ["Commercial Farming", null],
    ["Human Resources", null],
    ["Marketing", null],
    ["Academy", null],
    // Alumni opens on the cohort step, which has no switch.
    ["Alumni", /^Employment/],
    ["Business Development", null],
  ];

  it.each(departments)("keeps the %s draft for the session", async (department, step) => {
    const user = userEvent.setup();
    openDepartment(department);
    const box = async () => {
      const dialog = await openWindow(user);
      if (step) await user.click(within(dialog).getByRole("button", { name: step }));
      return within(dialog).getAllByRole("checkbox", { name: /does not apply/ })[0] as HTMLInputElement;
    };
    const first = await box();
    const before = first.checked;
    await user.click(first);
    await closeWindow(user);
    expect((await box()).checked).toBe(!before);
  });

  it("keeps a BD record saved from the question asked on closing", async () => {
    const user = userEvent.setup();
    openDepartment("Business Development");
    await openWindow(user);
    await user.click(recordButton("Edit", 1));
    await user.type(screen.getByLabelText(/^Note$/), "Kept through Save and close");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await openWindow(user);
    await user.click(recordButton("Expand", 1));
    expect(screen.getByText("Kept through Save and close")).toBeTruthy();
  });
});

describe("2. and 3. the website CSV import", () => {
  it("closes only the import window on Escape", async () => {
    const user = userEvent.setup();
    openDepartment("Marketing");
    await openWindow(user);
    await user.click(screen.getByRole("button", { name: /^Website Activity/ }));
    await user.click(screen.getByRole("button", { name: /Import CSV/ }));
    expect(screen.getAllByRole("dialog")).toHaveLength(2);
    await user.keyboard("{Escape}");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Marketing Data Submission" })).toBeTruthy();
  });

  it("reads grouped and decimal numbers", () => {
    expect(parseCsvNumber("3,000")).toBe(3000);
    expect(parseCsvNumber("12,500")).toBe(12500);
    expect(parseCsvNumber("1 200,50")).toBe(1200.5);
  });

  it("maps Google Analytics headings without help", () => {
    const fields = websiteCsvSpec().fields;
    const mapping = suggestCsvMapping(["Date", "Users", "Total users", "Key events", "Landing page"], fields);
    expect(mapping).toMatchObject({
      startDate: "Date",
      uniqueVisitors: "Users",
      conversions: "Key events",
      topLandingPage: "Landing page",
    });
  });

  it("imports a file and labels the figures CSV import", async () => {
    const user = userEvent.setup();
    openDepartment("Marketing");
    await openWindow(user);
    await user.click(screen.getByRole("button", { name: /^Website Activity/ }));
    await user.click(screen.getByRole("button", { name: /Import CSV/ }));
    const csv = 'Date,Sessions,Users,Enquiries,Key events,Landing page\n20260901,"13,000","12,500",40,12,/courses\n';
    const spec = websiteCsvSpec();
    const rows = parseCsv(csv);
    expect(buildCsvPreview(spec, rows[0], rows.slice(1), suggestCsvMapping(rows[0], spec.fields)).accepted).toHaveLength(1);
    const file = new File([csv], "ga.csv", { type: "text/csv" });
    fireEvent.change(screen.getByLabelText("CSV file"), { target: { files: [file] } });
    await user.click(await screen.findByRole("button", { name: "Validate rows" }));
    await user.click(screen.getByRole("button", { name: "Import 1 row(s)" }));
    expect(screen.getByText("CSV import", { exact: true })).toBeTruthy();
    expect(screen.getByText("/courses")).toBeTruthy();
  });
});

describe("8. a Marketing-only user and Business Development", () => {
  const marketing = userFromProfile({
    id: "m", name: "Marketing Only", email: "m@example.test", role: "marketing", departments: ["marketing"],
  });

  it("cannot open the BD page or see BD records on shared pages", () => {
    expect(userCanAccess(marketing, "/business-development")).toBe(false);
    expect(userCanAccess(marketing, "/marketing")).toBe(true);
    const canSee = departmentFilter(marketing);
    expect(canSee("Business Development")).toBe(false);
    expect(canSee("Marketing")).toBe(true);
  });
});

describe("10. status changes are audited when a record is saved to the draft", () => {
  const entries = () => latest.store.auditLog.filter((e) => /status_changed|stage_changed/.test(e.action));
  const setSelect = async (user: ReturnType<typeof userEvent.setup>, label: RegExp) => {
    const card = screen.getByRole("button", { name: "Save" }).closest("article") as HTMLElement;
    const select = within(card).getByLabelText(label) as HTMLSelectElement;
    const next = [...select.options].find((o) => o.value && o.value !== select.value)!.value;
    await user.selectOptions(select, next);
    return next;
  };

  it("includes a BD project's project status, before anything is submitted", async () => {
    const user = userEvent.setup();
    openDepartment("Business Development");
    await openWindow(user);
    await user.click(screen.getByRole("button", { name: /^Active Projects/ }));
    await user.click(recordButton("Edit", 1));
    const next = await setSelect(user, /^Project status/);
    expect(entries()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(entries().map((e) => e.action)).toContain("bd_project_status_changed"));
    expect(entries().find((e) => e.action === "bd_project_status_changed")!.summary).toContain(next);
  });

  it.each([
    [/^Campaigns/, /^Campaign /],
    [/^Partnerships/, /^Partnership /],
  ])("includes Marketing %s status", async (step, reference) => {
    const user = userEvent.setup();
    openDepartment("Marketing");
    await openWindow(user);
    await user.click(screen.getByRole("button", { name: step }));
    await user.click(recordButton("Edit", 1));
    await setSelect(user, /^Status/);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(entries().filter((e) => reference.test(e.summary))).toHaveLength(1));
  });
});

