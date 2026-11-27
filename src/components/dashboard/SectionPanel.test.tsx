import { cleanup, render, screen } from "@testing-library/react";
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

const PANEL_ROWS = [
  "Section figures",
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
  it.each(DEPARTMENTS)("sits at the top of the %s submission with all seven views", (_name, Modal) => {
    renderModal(Modal);
    const panel = screen.getByTestId("section-panel");
    for (const row of PANEL_ROWS) {
      expect(screen.getByRole("button", { name: new RegExp(`^(Expand|Collapse) ${row}$`) })).toBeTruthy();
    }
    // The first view is open by default and it is the only one.
    expect(panel.querySelectorAll('[aria-expanded="true"]').length).toBe(1);
    expect(screen.getByRole("button", { name: "Collapse Section figures" })).toBeTruthy();
    cleanup();
  });

  it("opens one view at a time", async () => {
    const user = userEvent.setup();
    renderModal(BdSubmitDataModal);

    await user.click(screen.getByRole("button", { name: "Expand Department Health" }));

    expect(screen.getByTestId("section-panel").querySelectorAll('[aria-expanded="true"]').length).toBe(1);
    expect(screen.getByRole("button", { name: "Expand Section figures" })).toBeTruthy();
    expect(screen.getByText(/Weighted 100 \/ 55 \/ 10/)).toBeTruthy();
  });

  it("puts the panel first, the register next and the commentary last", () => {
    renderModal(BdSubmitDataModal);

    const panel = screen.getByTestId("section-panel");
    const register = screen.getByText("Lead register");
    const commentary = screen.getByRole("button", { name: "Regenerate summary" });
    const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    expect(follows(panel, register)).toBe(true);
    expect(follows(register, commentary)).toBe(true);
  });
});
