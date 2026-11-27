import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DataStoreProvider } from "../../../data/DataStoreContext";
import { AuthProvider } from "../../../auth/AuthContext";
import { ToastProvider } from "../../common/ToastContext";
import { ProposalSection } from "./BdSections";
import {
  blankNewBusiness,
  blankOpportunity,
  blankProposal,
  createBlankBdReport,
  DEFAULT_BD_CONFIG,
} from "../../../data/businessDevelopmentSeed";
import type { Proposal } from "../../../types/businessDevelopment";

function setup(linked: boolean) {
  const report = createBlankBdReport({ cycleId: "bd-test", reportingPeriod: "September 2026", dueDate: "2026-09-30" });
  report.proposals.proposals = [
    {
      ...blankProposal(),
      id: "p1",
      client: "Green Farms",
      dateSubmitted: "2026-09-02",
      owner: "Zamo",
      proposalValue: 50000,
      status: "Submitted",
    },
  ];
  if (linked) {
    report.newBusiness.newBusiness = [
      { ...blankNewBusiness(), id: "n1", client: "Green Farms", proposalId: "p1", awardDate: "2026-09-10" },
    ];
    report.opportunities.opportunities = [
      { ...blankOpportunity(), id: "o1", opportunityName: "Green Farms supply", proposalId: "p1" },
    ];
  }
  const changes: unknown[] = [];
  let removedLinked: Proposal | null = null;
  render(
    <AuthProvider>
    <ToastProvider>
    <DataStoreProvider>
      <ProposalSection
        report={report}
        data={report.proposals}
        onChange={(next) => changes.push(next)}
        kpis={[]}
        config={DEFAULT_BD_CONFIG}
        actor="Zamo"
        edit={null}
        setEdit={() => {}}
        onRemoveLinked={(proposal) => {
          removedLinked = proposal;
        }}
      />
    </DataStoreProvider>
    </ToastProvider>
    </AuthProvider>
  );
  return {
    changes,
    removedLinked: () => removedLinked,
  };
}

describe("proposal removal", () => {
  it("offers three actions when the proposal was carried forward", async () => {
    const user = userEvent.setup();
    const result = setup(true);

    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = screen.getByRole("dialog");

    expect(within(dialog).getByRole("button", { name: "Remove proposal only" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Remove proposal and linked rows" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(dialog.textContent).toMatch(/New Business and Active Projects/);

    await user.click(within(dialog).getByRole("button", { name: "Remove proposal and linked rows" }));
    expect(result.changes.length).toBeGreaterThan(0);
    expect(result.removedLinked()?.id).toBe("p1");
  });

  it("leaves linked rows alone when only the proposal is removed", async () => {
    const user = userEvent.setup();
    const result = setup(true);

    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Remove proposal only" }));

    expect(result.removedLinked()).toBeNull();
  });

  it("disables the linked-row action when nothing was carried forward", async () => {
    const user = userEvent.setup();
    setup(false);

    await user.click(screen.getByRole("button", { name: "Expand record 1" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const button = screen.getByRole("button", { name: "Remove proposal and linked rows" }) as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });
});
