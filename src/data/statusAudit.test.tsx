import { act, render } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it } from "vitest";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "./DataStoreContext";
import { ToastProvider } from "../components/common/ToastContext";
import { blankEnquiryRecord, createBlankMarketingReport } from "./marketingSeed";
import { blankLead, createBlankBdReport } from "./businessDevelopmentSeed";
import type { ReportingFrequency } from "../types";

let currentStore: DataStoreValue;

function StoreProbe() {
  const store = useDataStore();
  useEffect(() => {
    currentStore = store;
  }, [store]);
  return null;
}

function renderStore() {
  return render(
    <ToastProvider>
      <DataStoreProvider>
        <StoreProbe />
      </DataStoreProvider>
    </ToastProvider>
  );
}

const change = { from: "New", to: "Contacted", at: "2026-09-05T08:00:00.000Z", by: "Zamo Shongwe" };

describe("status-change audit trail", () => {
  it("records Marketing enquiry status changes once, even after repeated saves", () => {
    renderStore();
    const report = createBlankMarketingReport({
      cycleId: "cyc-marketing-audit",
      reportingPeriod: "September 2026",
      frequency: "Monthly" as ReportingFrequency,
      startDate: "2026-09-01",
      dueDate: "2026-09-30",
    });
    report.enquiries.records = [
      {
        ...blankEnquiryRecord(),
        id: "e1",
        handledBy: "Zamo Shongwe",
        channel: "Email",
        programmeInterest: "Learnership",
        status: "Contacted",
        statusChanges: [change],
      },
    ];

    act(() => currentStore.saveMarketingDraft(report, "Zamo Shongwe"));
    const first = currentStore.auditLog.filter((e) => e.action === "marketing_status_changed");
    expect(first.length).toBe(1);
    expect(first[0].summary).toMatch(/Zamo Shongwe: New → Contacted/);

    act(() => currentStore.saveMarketingDraft(report, "Zamo Shongwe"));
    expect(currentStore.auditLog.filter((e) => e.action === "marketing_status_changed").length).toBe(1);
  });

  it("records BD lead, project stage and proposal status changes", () => {
    renderStore();
    const report = createBlankBdReport({
      cycleId: "cyc-bd-audit",
      reportingPeriod: "October 2026",
      dueDate: "2026-10-31",
    });
    report.leads.leads = [
      {
        ...blankLead(),
        id: "l1",
        organisation: "Audit lead",
        status: "Contacted",
        statusChanges: [change],
      },
    ];
    report.opportunities.opportunities = [
      {
        ...report.opportunities.opportunities[0],
        id: "p1",
        opportunityName: "Audit project",
        stage: "Implementation",
        statusChanges: [{ from: "Awaiting funding", to: "Implementation", at: change.at, by: change.by }],
      },
    ];
    report.proposals.proposals = [
      {
        id: "pr1",
        client: "Audit proposal",
        dateSubmitted: "2026-10-01",
        proposalValue: 1000,
        owner: "Zamo Shongwe",
        status: "Won",
        won: true,
        statusChanges: [{ from: "Submitted", to: "Won", at: change.at, by: change.by }],
      },
    ];

    act(() => currentStore.saveBdDraft(report, "Zamo Shongwe"));
    for (const action of ["bd_lead_status_changed", "bd_project_stage_changed", "bd_proposal_status_changed"]) {
      expect(currentStore.auditLog.filter((e) => e.action === action).length).toBe(1);
    }

    act(() => currentStore.saveBdDraft(report, "Zamo Shongwe"));
    for (const action of ["bd_lead_status_changed", "bd_project_stage_changed", "bd_proposal_status_changed"]) {
      expect(currentStore.auditLog.filter((e) => e.action === action).length).toBe(1);
    }
  });
});
