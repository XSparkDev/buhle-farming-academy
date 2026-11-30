import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../data/DataStoreContext";
import { ToastProvider } from "../components/common/ToastContext";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { Reports } from "./Reports";

let currentStore: DataStoreValue;

function StoreProbe() {
  const store = useDataStore();
  useEffect(() => {
    currentStore = store;
  }, [store]);
  return null;
}

beforeEach(() => {
  currentStore = undefined as unknown as DataStoreValue;
});

/** Signed in as an executive, who sees every department. */
function SignInAsExecutive() {
  const { login } = useAuth();
  useEffect(() => {
    login("u2");
  }, [login]);
  return null;
}

function renderReports() {
  return render(
    <MemoryRouter>
      <DataStoreProvider>
        <AuthProvider>
          <SignInAsExecutive />
          <ToastProvider>
            <StoreProbe />
            <Reports />
          </ToastProvider>
        </AuthProvider>
      </DataStoreProvider>
    </MemoryRouter>
  );
}

describe("Reports tabs", () => {
  it("opens on Weekly Management with submission, risk and action sections", () => {
    renderReports();
    expect(screen.getByText("Submission status per department")).toBeTruthy();
    expect(screen.getByText(/Overdue submissions/)).toBeTruthy();
    expect(screen.getByText(/Critical and emerging risks/)).toBeTruthy();
    expect(screen.getByText(/Open corrective actions/)).toBeTruthy();
  });

  it("shows every project report in its own tab, drawn from the BD register", async () => {
    const user = userEvent.setup();
    renderReports();
    await user.click(screen.getByRole("tab", { name: "Project Reports" }));

    expect(screen.getByText(/Drawn from each project's reporting schedule/)).toBeTruthy();
    expect(screen.getByText(/Project report register/)).toBeTruthy();
    for (const column of ["Project", "Client", "Frequency", "Due date", "Submitted on", "Status"]) {
      expect(screen.getByRole("columnheader", { name: column })).toBeTruthy();
    }
    expect(screen.getAllByText("Overdue").length).toBeGreaterThan(0);
    expect(screen.getByText(/Demo - requirements to be confirmed with the client/)).toBeTruthy();
  });

  it("renders the Monthly Executive KPI table and counts", async () => {
    const user = userEvent.setup();
    renderReports();
    await user.click(screen.getByRole("tab", { name: "Monthly Executive" }));
    expect(screen.getByText(/KPI performance/)).toBeTruthy();
    expect(screen.getByText("Risks")).toBeTruthy();
    expect(screen.getByText("Actions")).toBeTruthy();
    expect(screen.getByText("Submissions")).toBeTruthy();
    expect(currentStore.kpis.length).toBeGreaterThan(0);
  });

  it("renders the Board Pack from the Executive environment", async () => {
    const user = userEvent.setup();
    renderReports();
    await user.click(screen.getByRole("tab", { name: "Board Pack" }));
    expect(screen.getByText("Prepared from the Executive environment.")).toBeTruthy();
    expect(screen.getByText("Organisational health")).toBeTruthy();
    expect(screen.getByText("Top risks")).toBeTruthy();
  });

  it("keeps CSV exports in the Exports tab with the plain PDF note", async () => {
    const user = userEvent.setup();
    renderReports();
    await user.click(screen.getByRole("tab", { name: "Exports" }));
    expect(screen.getByRole("button", { name: "Export KPIs" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export Risks" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export Corrective Actions" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Export Project Reports" })).toBeNull();
    expect(screen.queryByText("Register exports")).toBeNull();
    expect(screen.getByText("PDF export is planned for a later phase.")).toBeTruthy();
  });
});
