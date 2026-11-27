import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { userCanAccess, visibleDepartments } from "../auth/permissions";
import { ToastProvider } from "../components/common/ToastContext";
import { TopNav } from "../components/layout/TopNav";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../data/DataStoreContext";
import { DEMO_USERS } from "../data/demoData";
import { departmentDisplayName } from "../data/masterData";
import { CorrectiveActions } from "./CorrectiveActions";
import { DataSubmissions } from "./DataSubmissions";
import { Marketing } from "./Marketing";
import { Reports } from "./Reports";
import { RiskCentre } from "./RiskCentre";

let store: DataStoreValue;

function Probe() {
  const value = useDataStore();
  useEffect(() => {
    store = value;
  }, [value]);
  return null;
}

/** Adds a user who may open Marketing and the shared pages, and signs them in. */
function MarketingOnly() {
  const { addUser } = useDataStore();
  const { users, login } = useAuth();
  useEffect(() => {
    if (!users.some((u) => u.id === "mk")) {
      addUser({
        id: "mk",
        name: "Marketing Only",
        email: "mk@buhle.demo",
        role: "marketing",
        access: ["/marketing", "/risk-centre", "/actions", "/reports", "/data"],
      });
    } else login("mk");
  }, [users, addUser, login]);
  return null;
}

function SignIn({ id }: { id: string }) {
  const { login } = useAuth();
  useEffect(() => {
    login(id);
  }, [id, login]);
  return null;
}

function show(page: ReactNode, as: "marketing" | string = "marketing", path = "/") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <DataStoreProvider>
        <AuthProvider>
          {as === "marketing" ? <MarketingOnly /> : <SignIn id={as} />}
          <ToastProvider>
            <Probe />
            {page}
          </ToastProvider>
        </AuthProvider>
      </DataStoreProvider>
    </MemoryRouter>
  );
}

const names = (departments: string[]) => departments.map((d) => departmentDisplayName(d as never));
const foreignRisks = () => store.risks.filter((r) => r.department !== "Marketing");
const text = () => document.body.textContent ?? "";

describe("a Marketing-only user on the shared pages", () => {
  it("cannot see BD or any other department's risks", () => {
    show(<RiskCentre />);
    expect(foreignRisks().length).toBeGreaterThan(0);
    for (const risk of foreignRisks()) expect(screen.queryByText(risk.name)).toBeNull();
    expect(screen.getByText(store.risks.find((r) => r.department === "Marketing")!.name)).toBeTruthy();
    const options = within(screen.getAllByRole("combobox")[0]).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["All Departments", "Marketing"]);
  });

  it("cannot widen the Risk Centre from a link to another department", () => {
    show(<RiskCentre />, "marketing", "/risk-centre?department=Business%20Development");
    expect((screen.getAllByRole("combobox")[0] as HTMLSelectElement).value).toBe("all");
    for (const risk of foreignRisks()) expect(screen.queryByText(risk.name)).toBeNull();
  });

  it("sees no BD cycle in Data / Submissions", () => {
    show(<DataSubmissions />);
    const departments = [...new Set(store.cycles.map((c) => c.department))];
    const table = screen.getByRole("table");
    for (const name of names(departments.filter((d) => d !== "Marketing"))) {
      expect(within(table).queryByRole("cell", { name })).toBeNull();
    }
    expect(text()).not.toContain("BD Pipeline");
  });

  it("sees only its own actions", () => {
    show(<CorrectiveActions />);
    const own = new Set(store.risks.filter((r) => r.department === "Marketing").map((r) => r.id));
    for (const action of store.actions.filter((a) => !own.has(a.riskId))) {
      expect(screen.queryByText(action.description)).toBeNull();
    }
    expect(screen.getAllByRole("row")).toHaveLength(1 + store.actions.filter((a) => own.has(a.riskId)).length);
  });

  it("gets no BD report tab or figures in Reports", async () => {
    const user = userEvent.setup();
    show(<Reports />);
    expect(screen.queryByRole("tab", { name: "Project Reports" })).toBeNull();
    for (const risk of foreignRisks()) expect(text()).not.toContain(risk.name);
    expect(text()).not.toContain("BD Pipeline");

    await user.click(screen.getByRole("tab", { name: "Monthly Executive" }));
    for (const kpi of store.kpis.filter((k) => k.department === "Business Development")) {
      expect(screen.queryByRole("cell", { name: kpi.name })).toBeNull();
    }
    expect(screen.queryByText("Farmer Support projects")).toBeNull();
  });

  it("falls back from a direct link to the hidden tab", () => {
    show(<Reports />, "marketing", "/reports?view=projectReports");
    expect(screen.queryByText(/Project report register/)).toBeNull();
    expect(screen.getByText("Submission status per department")).toBeTruthy();
  });

  it("counts only its own risks in the top bar", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    show(<TopNav />);
    const active = store.risks.filter((r) => r.status !== "Resolved");
    const own = active.filter((r) => r.department === "Marketing").length;
    expect(active.length).toBeGreaterThan(own);
    expect(text()).not.toContain(String(active.length));
  });
});

describe("who sees what", () => {
  const find = (id: string) => DEMO_USERS.find((u) => u.id === id)!;

  it("gives admin and executive everything, and nobody signed out anything", () => {
    expect(visibleDepartments(find("u9"))).toBeNull();
    expect(visibleDepartments(find("u2"))).toBeNull();
    expect(visibleDepartments(null)).toEqual([]);
  });

  it("follows the pages each person can open", () => {
    expect(visibleDepartments(find("u10"))!.sort()).toEqual(["Business Development", "Commercial Farming", "Marketing"]);
    expect(visibleDepartments(find("u6"))).toEqual(["Human Resources"]);
  });

  it("leaves Farmer Support access as it was", () => {
    expect(DEMO_USERS.filter((u) => userCanAccess(u, "/farming")).map((u) => u.name)).toEqual([
      "Lindiwe Dlamini",
      "Thabiso",
      "Sipho Mahlangu",
      "Zamo Shongwe",
      "System Admin",
    ]);
  });
});

describe("clickable dashboard cards", () => {
  it("opens the register behind a KPI card on that step", async () => {
    const user = userEvent.setup();
    show(<Marketing />, "u10");
    await user.click(screen.getByRole("button", { name: "Open the register behind Campaigns Delivered" }));
    expect(await screen.findByTestId("campaign-overview")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Close" }));
    await act(async () => {});
    // The header button still starts at the first step.
    await user.click(screen.getByRole("button", { name: "Submit Data" }));
    expect(screen.getByTestId("enquiry-insights")).toBeTruthy();
  });

  it("sends the health ring and Risk Pulse to this department's risks, and actions to Actions", () => {
    show(<Marketing />, "u10");
    for (const name of [/^Department Health \d+ out of 100: see Marketing risks$/, "Risk Pulse: see Marketing risks"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("/risk-centre?department=Marketing");
    }
    expect(screen.getByRole("link", { name: "Open Marketing corrective actions" }).getAttribute("href")).toBe("/actions");
    expect(screen.getByRole("button", { name: /^Open the register behind the .* trend$/ })).toBeTruthy();
  });

  it("never nests one control inside another", () => {
    show(<Marketing />, "u10");
    expect(document.querySelector("a a, a button, button a, button button, a [tabindex], button [tabindex]")).toBeNull();
  });

  it("opens the Risk Centre filtered to the linked department", () => {
    show(<RiskCentre />, "u2", "/risk-centre?department=Marketing");
    expect((screen.getAllByRole("combobox")[0] as HTMLSelectElement).value).toBe("Marketing");
  });
});
