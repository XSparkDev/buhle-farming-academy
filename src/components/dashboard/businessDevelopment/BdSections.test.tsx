import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../../../auth/AuthContext";
import { DataStoreProvider } from "../../../data/DataStoreContext";
import { blankLead, blankOpportunity, createBlankBdReport, DEFAULT_BD_CONFIG } from "../../../data/businessDevelopmentSeed";
import type { BdLeadsData, BdOpportunitiesData, Lead } from "../../../types/businessDevelopment";
import { recordButton } from "../../../test/recordButtons";
import { ToastProvider } from "../../common/ToastContext";
import { LeadSection, OpportunitySection, type LeadEditState } from "./BdSections";

const base = () => createBlankBdReport({ cycleId: "bd-test", reportingPeriod: "September 2026", dueDate: "2026-09-30" });

const lead = (extra: Partial<Lead> = {}): Lead => ({
  ...blankLead(),
  id: "l1",
  organisation: "Green Farms",
  dateReceived: "2026-09-02",
  owner: "Zamo",
  ...extra,
});

function setupLeads(row: Lead, linked = false) {
  const report = base();
  report.leads.leads = [row];
  if (linked) {
    report.opportunities.opportunities = [{ ...blankOpportunity(), id: "o1", opportunityName: "Green Farms supply", sourceLeadId: "l1" }];
  }
  const saved: BdLeadsData[] = [];
  const converted: Lead[] = [];
  const removed: boolean[] = [];
  const jumps: string[] = [];
  function Host() {
    const [data, setData] = useState(report.leads);
    const [edit, setEdit] = useState<LeadEditState | null>(null);
    return (
      <LeadSection
        report={{ ...report, leads: data }}
        data={data}
        onChange={(next) => {
          saved.push(next);
          setData(next);
        }}
        kpis={[]}
        config={DEFAULT_BD_CONFIG}
        actor="Zamo"
        edit={edit}
        setEdit={setEdit}
        onConverted={(l) => converted.push(l)}
        onRemoveLead={(_lead, alsoProject) => removed.push(alsoProject)}
        onJumpToProject={(id) => jumps.push(id)}
      />
    );
  }
  render(
    <AuthProvider>
      <ToastProvider>
        <DataStoreProvider>
          <Host />
        </DataStoreProvider>
      </ToastProvider>
    </AuthProvider>
  );
  return { saved, converted, removed, jumps, last: () => saved[saved.length - 1].leads[0] };
}

const block = () => screen.getByRole("button", { name: "Save" }).closest("article") as HTMLElement;
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Save" }));

describe("lead with a proposal", () => {
  it("shows the stage dropdown only at Proposal and refuses to save without one", async () => {
    const user = userEvent.setup();
    const result = setupLeads(lead());
    await user.click(recordButton("Edit", 1));
    expect(screen.queryByTestId("proposal-fields")).toBeNull();

    await user.selectOptions(within(block()).getByLabelText(/^Status/), "Proposal");
    expect(screen.getByTestId("proposal-fields").className).toMatch(/indigo/);
    await save(user);
    expect(screen.getByText(/Proposal stage is required/)).toBeTruthy();
    expect(result.saved).toHaveLength(0);

    await user.selectOptions(screen.getByLabelText(/^Proposal stage/), "Not set");
    await save(user);
    expect(result.last()).toMatchObject({ status: "Proposal", proposalStage: "Not set" });
  });

  it("keeps a history of each saved status and stage change", async () => {
    const user = userEvent.setup();
    const result = setupLeads(lead({ status: "Proposal", proposalStage: "Submitted" }));
    await user.click(recordButton("Edit", 1));
    await user.selectOptions(screen.getByLabelText(/^Proposal stage/), "Negotiation");
    await user.selectOptions(screen.getByLabelText(/^Proposal stage/), "Won");
    expect(screen.getByLabelText(/^What was won/)).toBeTruthy();
    expect(screen.getByText("Proposal won. Set the status to Converted to create the project.")).toBeTruthy();
    await save(user);

    await user.click(recordButton("Expand", 1));
    expect(result.last().proposalStageChanges).toHaveLength(1);
    expect(result.last().proposalStageChanges![0]).toMatchObject({ from: "Submitted", to: "Won", by: "Zamo" });
    const history = screen.getByRole("list", { name: "Status and proposal stage history" });
    expect(history.textContent).toContain("Proposal stage: Submitted → Won · Zamo");
  });

  it("asks for a project only when the lead is saved as Converted", async () => {
    const user = userEvent.setup();
    const result = setupLeads(lead({ status: "Qualified" }));
    await user.click(recordButton("Edit", 1));
    await user.selectOptions(within(block()).getByLabelText(/^Status/), "Converted");
    expect(result.converted).toHaveLength(0);
    await save(user);

    expect(result.converted.map((l) => l.id)).toEqual(["l1"]);
    expect(screen.queryByRole("button", { name: /Move to Active Projects|Carry forward/ })).toBeNull();
  });
});

describe("removing a lead", () => {
  it("shows a chip that jumps to the linked project", async () => {
    const user = userEvent.setup();
    const result = setupLeads(lead({ status: "Converted" }), true);
    await user.click(recordButton("Expand", 1));
    await user.click(screen.getByRole("button", { name: "Moved to project: Green Farms supply" }));
    expect(result.jumps).toEqual(["o1"]);
  });

  it("offers three choices when the lead has a project", async () => {
    const user = userEvent.setup();
    const result = setupLeads(lead({ status: "Converted" }), true);
    await user.click(recordButton("Expand", 1));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(dialog.textContent).toContain("Green Farms supply");

    await user.click(within(dialog).getByRole("button", { name: "Remove lead only" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove lead and project" }));
    expect(result.removed).toEqual([false, true]);
  });

  it("uses the simple confirmation when there is no project", async () => {
    const user = userEvent.setup();
    const result = setupLeads(lead());
    await user.click(recordButton("Expand", 1));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).queryByRole("button", { name: "Remove lead and project" })).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(result.saved[result.saved.length - 1].leads).toEqual([]);
  });
});

describe("removing a project that came from a lead", () => {
  it("warns that saving the lead again creates a new project", async () => {
    const user = userEvent.setup();
    const report = base();
    report.leads.leads = [lead({ status: "Converted" })];
    report.opportunities.opportunities = [{ ...blankOpportunity(), id: "o1", opportunityName: "Supply", sourceLeadId: "l1" }];
    const saved: BdOpportunitiesData[] = [];
    render(
      <AuthProvider>
        <ToastProvider>
          <DataStoreProvider>
            <OpportunitySection
              report={report}
              data={report.opportunities}
              onChange={(next) => saved.push(next)}
              kpis={[]}
              config={DEFAULT_BD_CONFIG}
              edit={null}
              setEdit={() => {}}
            />
          </DataStoreProvider>
        </ToastProvider>
      </AuthProvider>
    );
    await user.click(recordButton("Expand", 1));
    expect(screen.getByRole("button", { name: "From lead: Green Farms" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toMatch(/came from the lead "Green Farms".*creates a new project/);
    await user.click(within(dialog).getByRole("button", { name: "Remove project" }));
    expect(saved[0].opportunities).toEqual([]);
  });
});
