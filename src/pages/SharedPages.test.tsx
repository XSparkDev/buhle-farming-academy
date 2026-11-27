import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../data/DataStoreContext";
import { ToastProvider } from "../components/common/ToastContext";
import { DataSubmissions } from "./DataSubmissions";
import { ExecutiveOverview } from "./ExecutiveOverview";
import { RiskCentre } from "./RiskCentre";
import { BusinessDevelopment } from "./BusinessDevelopment";

let currentStore: DataStoreValue;

function StoreProbe() {
  const store = useDataStore();
  useEffect(() => {
    currentStore = store;
  }, [store]);
  return null;
}

function SignIn({ userId }: { userId: string }) {
  const { login } = useAuth();
  useEffect(() => {
    login(userId);
  }, [login, userId]);
  return null;
}

function withProviders(node: ReactNode, userId?: string) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        {userId ? <SignIn userId={userId} /> : null}
        <ToastProvider>
          <DataStoreProvider>
            <StoreProbe />
            {node}
          </DataStoreProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("submitter names on shared pages", () => {
  it("shows who submitted a cycle in Data/Submissions, including HR", () => {
    withProviders(<DataSubmissions />, "u2");
    act(() => currentStore.submitCycle("cyc-hr-data-2026-09", "Lindiwe Dlamini"));

    expect(screen.getByText("Submitted by")).toBeTruthy();
    expect(screen.getByText("Lindiwe Dlamini")).toBeTruthy();
    expect(screen.getAllByText("-").length).toBeGreaterThan(0);
  });

  it("shows who submitted a cycle in the Executive Overview submission table", () => {
    withProviders(<ExecutiveOverview />, "u10");
    act(() => currentStore.submitCycle("cyc-finance-2026-09", "Thabiso"));

    expect(screen.getByText("Submitted by")).toBeTruthy();
    // The name also appears in the owner filter, so look in the table itself.
    expect(screen.getByRole("cell", { name: "Thabiso" })).toBeTruthy();
  });

  it("shows who submitted the current cycle on the department dashboard", () => {
    withProviders(<BusinessDevelopment />, "u10");
    act(() => currentStore.submitCycle("cyc-bd-2026-10", "Zamo Shongwe"));

    expect(screen.getByText("Submitted by")).toBeTruthy();
    expect(screen.getAllByText("Zamo Shongwe").length).toBeGreaterThan(0);
  });
});

describe("Risk Centre department filter", () => {
  it("defaults the combined BD and Marketing role to My departments", async () => {
    const user = userEvent.setup();
    withProviders(<RiskCentre />, "u10");

    // The department select is the first combobox on the page.
    const select = screen.getAllByRole("combobox")[0] as HTMLSelectElement;
    expect(select.value).toBe("mine");
    expect(screen.getByRole("option", { name: "My departments" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "All departments" })).toBeTruthy();
    expect(screen.queryByText("Absenteeism not tracked (data gap)")).toBeNull();

    // "All departments" means all of hers: another department's risk stays hidden.
    await user.selectOptions(select, "all");
    expect(screen.queryByText("Absenteeism not tracked (data gap)")).toBeNull();
  });

  it("leaves other roles on All Departments", () => {
    withProviders(<RiskCentre />, "u2");
    const select = screen.getAllByRole("combobox")[0] as HTMLSelectElement;
    expect(select.value).toBe("all");
    expect(screen.getByRole("option", { name: "All Departments" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "My departments" })).toBeNull();
  });
});
