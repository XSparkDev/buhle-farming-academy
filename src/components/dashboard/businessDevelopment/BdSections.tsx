import { formatTimestamp } from "../../../data/format";
import { SectionControlsContext } from "../sectionChromeContext";
import { EditableSummary } from "../EditableSummary";
import { useSectionChange } from "../useSectionChange";
import { panelValue } from "../panelContext";
import { FilteredTable } from "../FilteredTable";
import { SectionPanel } from "../SectionPanel";
import { useEffect, useState, type Dispatch, type ReactNode, type MutableRefObject, type SetStateAction } from "react";
import { RecordBlock, ReadOnlyField, type SummaryColumn } from "../RecordBlock";
import { ConfirmDialog, ConfirmRemoveButton } from "../ConfirmDialog";
import { RegisterFilterBar } from "../RegisterFilterBar";
import { useRegisterFilter } from "../useRegisterFilter";
import {
  RegisterGuardNote,
  useRegisterEditor,
  type RecordEditState,
  type RegisterEditHandle,
} from "../useRegisterEditor";
import { ProgressBarSegmented } from "../ProgressBarSegmented";
import { StatusChip } from "../StatusChip";
import {
  Fieldset,
  NumberField,
  OwnerField,
  Readout,
  SelectField,
  TextArea,
  TextField,
} from "../RegisterFields";
import { NoDataNote, NotApplicableToggle, SourceTag, WarningPreview } from "../RegisterChrome";
import { ProjectContactsEditor } from "./ProjectContactsEditor";
import { ProjectReportingEditor } from "./ProjectReportingEditor";
import { ClientHistoryList, ClientHistoryPanel } from "./ClientHistory";
import { DEMO_USERS } from "../../../data/demoData";

const OWNER_SUGGESTIONS = DEMO_USERS.filter(
  (u) => u.role === "business_development" || u.role === "business_development_marketing"
).map((u) => u.name);
import type { Kpi } from "../../../types";
import {
  BD_KPI_IDS,
  BD_SECTION_PURPOSE,
  type BdConfig,
  type BdLeadsData,
  type BdOpportunitiesData,
  type BdReport,
  type BdSectionKey,
  type Lead,
  type Opportunity,
} from "../../../types/businessDevelopment";
import {
  blankLead,
  blankOpportunity,
  LEAD_STATUS_CONVERTED,
  LEAD_STATUS_PROPOSAL,
} from "../../../data/businessDevelopmentSeed";
import { validateBdReport } from "../../../data/businessDevelopmentValidation";
import {
  contactsThisQuarter,
  deriveClientList,
  generateBdSectionCommentary,
  leadAttention,
  overdueReports,
  previewBdStatus,
  projectAwaitingFundingOverdue,
  projectReportProgress,
  projectReportProgressText,
  summariseLeads,
  summariseNewBusiness,
  summariseOpportunities,
  summariseProposals,
} from "../../../data/businessDevelopmentEngine";

/**
 * The two Business Development registers: Leads and Active Projects.
 *
 * Same shape as the Marketing, Operations, Alumni and Academy sections: rows
 * are typed, every rate is derived from them and shown read-only beneath the
 * register, and each section can be marked Not Applicable for a period in
 * which the activity genuinely did not happen. There is no percentage input
 * anywhere in this file - the win rate in particular is the figure a BD
 * manager is most tempted to type, and the one the engine must own.
 */

function uid(): string {
  return `bd-rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const money = (v: number | null | undefined) =>
  v === null || v === undefined
    ? "Not derived yet"
    : `R ${Math.round(v).toLocaleString("en-ZA").replace(/,/g, " ")}`;

const num = (v: number | null | undefined) =>
  v === null || v === undefined ? "Not derived yet" : v.toLocaleString("en-ZA");

const pct = (v: number | null | undefined) => (v === null || v === undefined ? "Not derived yet" : `${v.toFixed(1)}%`);

interface SectionProps<T> {
  report: BdReport;
  data: T;
  onChange: (data: T) => void;
  kpis: Kpi[];
  config: BdConfig;
  /** Name of the signed-in user, used for in-session history entries. */
  actor?: string;
  /** Record to expand, focus and briefly highlight after a cross-register move. */
  highlightId?: string | null;
  onHighlightDone?: () => void;
  /** Jumps to the source record of a moved/created row. */
  onJumpToLead?: (leadId: string) => void;
  onJumpToProject?: (projectId: string) => void;
  /** Returns an over-funding project to Leads. */
  onReturnToLeads?: (project: Opportunity) => void;
}

function SectionShell({
  report,
  notApplicable,
  onNotApplicable,
  what,
  purpose,
  children,
}: {
  report: BdReport;
  notApplicable: boolean;
  onNotApplicable: (v: boolean) => void;
  what: string;
  purpose: string;
  children: ReactNode;
}) {
  // Handed to the section panel, which places these below the preview.
  const controls = (
    <>
      <SourceTag
        kind={report.dataSource?.kind === "Manual Entry" ? "Manual entry" : "Not submitted"}
        period={report.reportingPeriod}
        footnote="Typed by the Business Development office from the pipeline record"
      />
      <p className="text-[11px] text-ink-soft/50">
        Data source shows how this section's figures got here: Manual entry = typed in by a person; CSV import =
        loaded from an analytics CSV file; Not submitted = nothing recorded yet.
      </p>
      <p className="text-xs text-ink-soft/60">{purpose}</p>
      <NotApplicableToggle checked={notApplicable} onChange={onNotApplicable} what={what} />
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      {notApplicable ? (
        <>
          {controls}
          <NoDataNote
            what={what}
            reason="Marked Not Applicable. No KPI will be derived from this section and submission is not blocked."
          />
        </>
      ) : (
        <SectionControlsContext.Provider value={controls}>{children}</SectionControlsContext.Provider>
      )}
    </div>
  );
}

function SectionCommentary<T extends { commentary: string; commentaryGenerated?: boolean }>({
  storageKey,
  section,
  report,
  config,
  data,
  change,
  hint,
  placeholder,
}: {
  storageKey: string;
  section: BdSectionKey;
  report: BdReport;
  config: BdConfig;
  data: T;
  change: (patch: { commentary: string; commentaryGenerated: boolean }) => void;
  hint: string;
  placeholder: string;
}) {
  const generated = generateBdSectionCommentary(report, section, config);
  return (
    <EditableSummary
      storageKey={storageKey}
      value={data.commentary}
      onSave={(value) => change({ commentary: value, commentaryGenerated: false })}
      hint={hint}
      placeholder={placeholder}
      generated={generated}
      onRegenerate={() => change({ commentary: generated, commentaryGenerated: true })}
    />
  );
}

function Preview({ items }: { items: { kpi: Kpi | undefined; value: number | null; emptyNote: string }[] }) {
  return <WarningPreview items={items} previewStatus={previewBdStatus} />;
}

// ---------------------------------------------------------------------------
// Section 1 - Leads
// ---------------------------------------------------------------------------

export type LeadEditState = RecordEditState<Lead>;
export type OpportunityEditState = RecordEditState<Opportunity>;

/** Every register takes its open-record state from the modal, so an unsaved
 *  edit survives a move to another section and the modal can offer to save or
 *  discard it on close. */
export interface RegisterEditProps<T> {
  edit: RecordEditState<T> | null;
  setEdit: Dispatch<SetStateAction<RecordEditState<T> | null>>;
  editRef?: MutableRefObject<RegisterEditHandle | null>;
}

export type LeadSectionExtra = RegisterEditProps<Lead> & {
  /** Called when a lead is saved as Converted and has no project yet. */
  onConverted?: (lead: Lead) => void;
  /** Removes a lead that has a project, either keeping or removing it. */
  onRemoveLead?: (lead: Lead, alsoProject: boolean) => void;
};

const stageChip = (stage: string) => <StatusChip status={stage} tone="indigo" compact />;

/** Every status and proposal stage change on one lead, newest first. */
function LeadHistory({ lead }: { lead: Lead }) {
  const entries = [
    ...(lead.statusChanges ?? []).map((c) => ({ ...c, what: "Status" })),
    ...(lead.proposalStageChanges ?? []).map((c) => ({ ...c, what: "Proposal stage" })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-ink/[0.03] px-3 py-2 sm:col-span-2 lg:col-span-3">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">
        Status and proposal stage history
      </span>
      {entries.length === 0 ? (
        <span className="text-[11px] text-ink-soft/50">No changes recorded.</span>
      ) : (
        <ul className="flex flex-col gap-0.5" aria-label="Status and proposal stage history">
          {entries.map((entry, i) => (
            <li key={`${entry.at}-${entry.what}-${i}`} className="text-[11px] text-ink-soft/70">
              {entry.what}: {entry.from || "not set"} → {entry.to} · {entry.by} · {formatTimestamp(entry.at)}
            </li>
          ))}
        </ul>
      )}
      <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
    </div>
  );
}

/** Add button, with the one-open-record rule stated in words next to the
 *  disabled button rather than only implied by it. */
function RegisterControls({
  onAdd,
  addLabel,
  blocked,
  message,
}: {
  onAdd: () => void;
  addLabel: string;
  blocked: boolean;
  message?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-4">
      <button
        type="button"
        disabled={blocked}
        onClick={onAdd}
        className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-ink/5 disabled:opacity-40"
      >
        + {addLabel}
      </button>
      {blocked && <span className="text-[11px] text-ink-soft/50">Save or cancel the open record first.</span>}
      <RegisterGuardNote message={message} />
    </div>
  );
}

export function LeadSection({
  report,
  data,
  onChange,
  kpis,
  config,
  actor = "Unknown",
  onConverted,
  onRemoveLead,
  onJumpToProject,
  edit,
  setEdit,
  editRef,
}: SectionProps<BdLeadsData> & LeadSectionExtra) {
  const change = useSectionChange(data, onChange);
  const summary = summariseLeads(report);
  const proposals = summariseProposals(report);
  const [removingLead, setRemovingLead] = useState<Lead | null>(null);
  const projectFor = (leadId: string) => report.opportunities.opportunities.find((o) => o.sourceLeadId === leadId);
  const update = (id: string, patch: Partial<Lead>) => {
    let saved: Lead | undefined;
    const leads = data.leads.map((r) => {
      if (r.id !== id) return r;
      const next = { ...r, ...patch };
      const at = new Date().toISOString();
      // Compared with the saved record, not the draft, so only a saved change counts.
      if (next.status !== r.status) {
        next.statusChanges = [...(r.statusChanges ?? []), { from: r.status, to: next.status, at, by: actor }];
      }
      if ((next.proposalStage ?? "") !== (r.proposalStage ?? "")) {
        next.proposalStageChanges = [
          ...(r.proposalStageChanges ?? []),
          { from: r.proposalStage ?? "", to: next.proposalStage ?? "", at, by: actor },
        ];
      }
      saved = next;
      return next;
    });
    change({ leads });
    if (saved && saved.status === LEAD_STATUS_CONVERTED && !projectFor(saved.id)) onConverted?.(saved);
  };

  const owners = Array.from(new Set(data.leads.map((r) => r.owner).filter(Boolean)));
  const filter = useRegisterFilter(data.leads, {
    searchKeys: ["organisation", "contact"],
    statusKey: "status",
    ownerKey: "owner",
    dateKey: "dateReceived",
  });

  const editor = useRegisterEditor<Lead>({
    edit,
    setEdit,
    editRef,
    validate: (draft) =>
      validateBdReport({ ...report, leads: { ...data, leads: [draft] } }, { config })
        .issues.filter((issue) => issue.section === "leads")
        .map((issue) => issue.message.replace(/^Lead 1 - /, "")),
    commit: (id, draft) => update(id, draft),
    dropRow: (id) => change({ leads: data.leads.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  // Created and Updated are printed by RecordBlock itself, so they are not
  // repeated here. Status is the chip in the header, not a column.
  const summaryColumns: SummaryColumn<Lead>[] = [
    {
      key: "organisation",
      label: "Organisation",
      render: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{row.organisation || "-"}</span>
          {row.contact && <span className="truncate text-[10px] font-normal text-ink-soft/50">{row.contact}</span>}
        </span>
      ),
    },
    { key: "source", label: "Source", render: (row) => row.source || "-" },
    { key: "nextAction", label: "Next action", render: (row) => row.nextAction || "-" },
    { key: "estimatedValue", label: "Estimated value", render: (row) => panelValue(money(row.estimatedValue)).text },
    { key: "owner", label: "Owner", render: (row) => row.owner || "-" },
  ];

  return (
    <SectionShell
      report={report}
      notApplicable={data.notApplicable}
      onNotApplicable={(notApplicable) => change({ notApplicable })}
      what="Lead reporting"
      purpose={BD_SECTION_PURPOSE.leads}
    >
      <SectionPanel
  summary={<SectionCommentary storageKey="Lead summary"
        section="leads"
        report={report}
        config={config}
        data={data}
        change={change}
        hint="What changed this period, and why"
        placeholder="Where the leads came from, and what happened to them"
      />}
  previewStatus={previewBdStatus}
  items={[
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.newLeads),
            value: summary?.count ?? null,
            emptyNote: "No leads recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.leadToOpportunityConversion),
            value: summary?.convertedPct ?? null,
            emptyNote: "No leads recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.proposalsSubmitted),
            value: proposals?.total ?? null,
            emptyNote: "No lead has a proposal stage.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.proposalWinRate),
            value: proposals?.winRatePct ?? null,
            emptyNote: "No proposal has been decided yet.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.proposalConversionRate),
            value: proposals?.conversionRatePct ?? null,
            emptyNote: "No proposal has been sent yet.",
          },
        ]}
  preview={(items) => <Preview
        items={items}
      />}
  figures={<>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Readout label="Leads received" value={num(summary?.count)} />
        <Readout label="Converted" value={num(summary?.converted)} hint="Status = Converted" />
        <Readout label="Conversion rate" value={pct(summary?.convertedPct)} />
        <Readout label="Estimated value" value={money(summary?.estimatedValue)} />
        <Readout label="Proposals sent" value={num(proposals?.total)} />
        <Readout label="Proposals won / lost" value={proposals ? `${proposals.won} / ${proposals.lost}` : num(null)} />
        <Readout label="Win rate (decided)" value={pct(proposals?.winRatePct)} />
        <Readout label="Value of proposals sent" value={money(proposals?.submittedValue)} />
      </div>
</>}
/>

<ConfirmDialog
        open={Boolean(removingLead)}
        title="Remove this lead?"
        message={
          removingLead
            ? `"${removingLead.organisation || "This lead"}" has a project, "${projectFor(removingLead.id)?.opportunityName || "untitled"}". Choose whether the project stays.`
            : ""
        }
        onClose={() => setRemovingLead(null)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => {} },
          {
            label: "Remove lead only",
            tone: "danger",
            onClick: () => {
              if (removingLead) onRemoveLead?.(removingLead, false);
            },
          },
          {
            label: "Remove lead and project",
            tone: "danger",
            onClick: () => {
              if (removingLead) onRemoveLead?.(removingLead, true);
            },
          },
        ]}
      />

<Fieldset
        title="Lead register"
        description="One compact row per enquiry. Click a row to read it; use the pencil to edit one record at a time."
      >
        <RegisterFilterBar
          filter={filter.filter}
          setFilter={filter.setFilter}
          onClear={filter.clear}
          showing={filter.filtered.length}
          total={data.leads.length}
          statuses={config.leadStatuses as string[]}
          owners={owners}
          searchLabel="Search organisation or contact"
        />
        <RegisterControls
          blocked={Boolean(edit)}
          message={editor.blockedMessage}
          addLabel="Add lead"
          onAdd={() => {
            const row = { ...blankLead(), id: uid(), owner: actor };
            // Newest first, beside the button. Clearing filters keeps the blank record visible.
            filter.clear();
            change({ leads: [row, ...data.leads] });
            editor.startEdit(row, true);
          }}
        />
        <div className="flex flex-col gap-2">
          {filter.filtered.length === 0 ? (
            <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
              No leads recorded yet. Adjust the filters or add a lead.
            </p>
          ) : (
            filter.filtered.map((row, index) => {
              const isEditing = edit?.id === row.id;
              const source = isEditing ? edit.draft : row;
              const note = leadAttention(row);
              const project = projectFor(row.id);
              return (
                <RecordBlock<Lead>
                  key={row.id}
                  row={source}
                  index={index}
                  highlight={editor.highlightId === row.id}
                  summaryColumns={summaryColumns}
                  status={row.status}
                  badge={row.status === LEAD_STATUS_PROPOSAL && row.proposalStage ? stageChip(row.proposalStage) : null}
                  expanded={editor.expanded.includes(row.id) || isEditing}
                  editing={isEditing}
                  errors={isEditing ? editor.errors : []}
                  onToggle={() => editor.toggle(row.id)}
                  onEdit={() => (isEditing ? editor.discardEdit() : editor.startEdit(row))}
                  onSave={editor.saveEdit}
                  onCancel={editor.discardEdit}
                  createdAt={row.createdAt}
                  updatedAt={row.updatedAt}
                  editFields={
                    <>
                      <TextField label="Date received" type="date" value={source.dateReceived} required onChange={(v) => patchDraft({ dateReceived: v })} />
                      <TextField label="Organisation" value={source.organisation} required onChange={(v) => patchDraft({ organisation: v })} />
                      <TextField label="Contact person" value={source.contact} onChange={(v) => patchDraft({ contact: v })} />
                      <SelectField label="Source" value={source.source} options={config.leadSources as string[]} required onChange={(v) => patchDraft({ source: v } as never)} />
                      <SelectField label="Status" value={source.status} options={config.leadStatuses} required onChange={(v) => patchDraft({ status: v })} />
                      {source.status === LEAD_STATUS_PROPOSAL && (
                        <div data-testid="proposal-fields" className="grid grid-cols-1 gap-x-6 gap-y-5 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 sm:col-span-2 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-3">
                          <SelectField
                            label="Proposal stage"
                            value={source.proposalStage ?? ""}
                            options={config.proposalStages}
                            required
                            blankLabel="Choose a stage"
                            blankDisabled
                            onChange={(v) => patchDraft({ proposalStage: v })}
                          />
                          <NumberField label="Proposal value" prefix="R" value={source.proposalValue ?? null} onChange={(v) => patchDraft({ proposalValue: v })} />
                          <TextField label="Date submitted" type="date" value={source.proposalDateSubmitted ?? ""} onChange={(v) => patchDraft({ proposalDateSubmitted: v })} />
                          <TextField label="Expected decision" type="date" value={source.expectedDecisionDate ?? ""} onChange={(v) => patchDraft({ expectedDecisionDate: v })} />
                          {source.proposalStage === "Won" && (
                            <TextField label="What was won" value={source.whatWasWon ?? ""} onChange={(v) => patchDraft({ whatWasWon: v })} />
                          )}
                          {source.proposalStage === "Lost" && (
                            <TextField label="Lost reason (optional)" value={source.lostReason ?? ""} onChange={(v) => patchDraft({ lostReason: v })} />
                          )}
                          {source.proposalStage === "Won" && (
                            <p className="text-xs font-medium text-indigo-900 sm:col-span-2 lg:col-span-3">
                              Proposal won. Set the status to Converted to create the project.
                            </p>
                          )}
                        </div>
                      )}
                      <NumberField label="Estimated value" prefix="R" value={source.estimatedValue ?? null} onChange={(v) => patchDraft({ estimatedValue: v })} />
                      <OwnerField value={source.owner} suggestions={OWNER_SUGGESTIONS} onChange={(v) => patchDraft({ owner: v })} />
                      <SelectField label="Next action" value={source.nextAction ?? ""} options={config.nextActions} onChange={(v) => patchDraft({ nextAction: v })} />
                      <TextField label="Next action date" type="date" value={source.nextActionDate ?? ""} onChange={(v) => patchDraft({ nextActionDate: v })} />
                      <TextArea label="Note" value={source.notes ?? ""} rows={1} onChange={(v) => patchDraft({ notes: v })} />
                    </>
                  }
                  readOnly={
                    <>
                      <ReadOnlyField label="Date received" value={row.dateReceived || "-"} />
                      <ReadOnlyField label="Contact person" value={row.contact || "-"} />
                      <ReadOnlyField label="Next action date" value={row.nextActionDate || "-"} />
                      <ReadOnlyField label="Source" value={row.source || "-"} />
                      <ReadOnlyField label="Status" value={<StatusChip status={row.status} compact />} />
                      <ReadOnlyField label="Note" value={row.notes || "-"} />
                      {row.proposalStage && (
                        <>
                          <ReadOnlyField label="Proposal stage" value={stageChip(row.proposalStage)} />
                          <ReadOnlyField label="Proposal value" value={panelValue(money(row.proposalValue)).text} />
                          <ReadOnlyField label="Date submitted" value={row.proposalDateSubmitted || "-"} />
                          <ReadOnlyField label="Expected decision" value={row.expectedDecisionDate || "-"} />
                          {row.proposalStage === "Won" && <ReadOnlyField label="What was won" value={row.whatWasWon || "-"} />}
                          {row.lostReason && <ReadOnlyField label="Lost reason" value={row.lostReason} />}
                          {row.status === LEAD_STATUS_PROPOSAL && row.proposalStage === "Won" && (
                            <p className="text-xs font-medium text-indigo-900 sm:col-span-2 lg:col-span-3">
                              Proposal won. Set the status to Converted to create the project.
                            </p>
                          )}
                        </>
                      )}
                      <LeadHistory lead={row} />
                      {note && <p className="sm:col-span-3 rounded-xl border border-butter-dark/50 bg-butter/20 px-2 py-1.5 text-[11px] font-medium text-ink">{note}</p>}
                    </>
                  }
                  actions={
                    <>
                    {project && (
                      <button
                        type="button"
                        onClick={() => onJumpToProject?.(project.id)}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        Moved to project: {project.opportunityName || "untitled"}
                      </button>
                    )}
                    {project ? (
                      <button
                        type="button"
                        onClick={() => setRemovingLead(row)}
                        className="rounded-full px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    ) : (
                      <ConfirmRemoveButton
                        label="Remove"
                        name={`lead "${row.organisation || "untitled"}"`}
                        onConfirm={() => change({ leads: data.leads.filter((r) => r.id !== row.id) })}
                      />
                    )}
                    </>
                  }
                >
                  {!isEditing && <ClientHistoryPanel report={report} client={row.organisation} />}
                </RecordBlock>
              );
            })
          )}
        </div>
      </Fieldset>
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Section 2 - Active Projects
// ---------------------------------------------------------------------------

export function OpportunitySection({
  report,
  data,
  onChange,
  kpis,
  config,
  actor = "Unknown",
  onReturnToLeads,
  highlightId,
  onHighlightDone,
  onJumpToLead,
  edit,
  setEdit,
  editRef,
}: SectionProps<BdOpportunitiesData> & RegisterEditProps<Opportunity>) {
  const change = useSectionChange(data, onChange);
  const summary = summariseOpportunities(report, config);
  const newBusiness = summariseNewBusiness(report);
  const [removing, setRemoving] = useState<Opportunity | null>(null);
  const [returning, setReturning] = useState<Opportunity | null>(null);

  const update = (id: string, patch: Partial<Opportunity>) =>
    onChange({
      ...data,
      opportunities: data.opportunities.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.stage !== undefined && patch.stage !== r.stage) {
          next.statusChanges = [
            ...(r.statusChanges ?? []),
            { from: r.stage, to: patch.stage, at: new Date().toISOString(), by: actor },
          ];
        }
        if (patch.projectStatus !== undefined && patch.projectStatus !== r.projectStatus) {
          next.projectStatusChanges = [
            ...(r.projectStatusChanges ?? []),
            { from: r.projectStatus ?? "", to: patch.projectStatus, at: new Date().toISOString(), by: actor },
          ];
        }
        if (patch.estimatedValue !== undefined && patch.estimatedValue !== r.estimatedValue) {
          const existing =
            r.valueHistory && r.valueHistory.length > 0
              ? r.valueHistory
              : r.estimatedValue !== null
                ? [{ date: r.dateCreated, value: r.estimatedValue, changedBy: r.owner }]
                : [];
          next.valueHistory = [
            ...existing,
            { date: new Date().toISOString().slice(0, 10), value: patch.estimatedValue ?? 0, changedBy: actor },
          ];
        }
        return next;
      }),
    });

  const editor = useRegisterEditor<Opportunity>({
    edit,
    setEdit,
    editRef,
    validate: (draft) =>
      validateBdReport({ ...report, opportunities: { ...data, opportunities: [draft] } }, { config })
        .issues.filter((issue) => issue.section === "opportunities")
        .map((issue) => issue.message.replace(/^Project 1 - /, "")),
    commit: (id, draft) => update(id, draft),
    dropRow: (id) => change({ opportunities: data.opportunities.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  useEffect(() => {
    if (!highlightId) return;
    editor.expandAll([highlightId]);
    const node = document.querySelector(`[data-record-id="${highlightId}"]`) as HTMLElement | null;
    if (typeof node?.scrollIntoView === "function") node.scrollIntoView({ block: "center" });
    node?.querySelector<HTMLButtonElement>("button")?.focus();
    const timer = window.setTimeout(() => onHighlightDone?.(), 2000);
    return () => window.clearTimeout(timer);
    // editor is recreated each render; including it would loop on expand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightId, onHighlightDone]);

  const owners = Array.from(new Set(data.opportunities.map((r) => r.owner).filter(Boolean)));
  const filter = useRegisterFilter(data.opportunities, {
    searchKeys: ["opportunityName", "client"],
    statusKey: "stage",
    ownerKey: "owner",
    dateKey: "dateCreated",
  });

  // Stage is the chip in the record header and the project status is the badge
  // beside it, so neither is repeated as a column; Created and Updated are
  // printed by RecordBlock itself.
  const summaryColumns: SummaryColumn<Opportunity>[] = [
    {
      key: "opportunityName",
      label: "Project",
      render: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{row.opportunityName || "-"}</span>
          {row.client && <span className="truncate text-[10px] font-normal text-ink-soft/50">{row.client}</span>}
        </span>
      ),
    },
    { key: "estimatedValue", label: "Project value", render: (row) => panelValue(money(row.estimatedValue)).text },
    {
      key: "reporting",
      label: "Reports",
      render: (row) => {
        const progress = projectReportProgress(row);
        if (progress.total === 0) return <span className="text-ink-soft/40">No schedule</span>;
        return (
          <ProgressBarSegmented
            compact
            text={projectReportProgressText(progress)}
            segments={[
              { label: "Submitted on time", value: progress.onTime, tone: "green" },
              { label: "Submitted late", value: progress.late, tone: "amber" },
              { label: "Overdue", value: progress.overdue, tone: "red" },
              { label: "Upcoming", value: progress.upcoming, tone: "grey" },
            ]}
          />
        );
      },
    },
    {
      key: "contacts",
      label: "Contacts this quarter",
      render: (row) => `${contactsThisQuarter(row)} in 90 days`,
    },
    { key: "owner", label: "Owner", render: (row) => row.owner || "-" },
  ];

  return (
    <SectionShell
      report={report}
      notApplicable={data.notApplicable}
      onNotApplicable={(notApplicable) => change({ notApplicable })}
      what="Active Project reporting"
      purpose={BD_SECTION_PURPOSE.opportunities}
    >
      <SectionPanel
  summary={<SectionCommentary storageKey="Opportunity summary"
        section="opportunities"
        report={report}
        config={config}
        data={data}
        change={change}
        hint="What changed this period, and why"
        placeholder="Which projects moved, which stalled, and what happens next"
      />}
  previewStatus={previewBdStatus}
  items={[
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.activeOpportunities),
            value: summary?.active ?? null,
            emptyNote: "No projects recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.pipelineValue),
            value: summary?.pipelineValue ?? null,
            emptyNote: "No projects recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.opportunitiesStalled),
            value: summary?.stalled ?? null,
            emptyNote: "No projects recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.awaitingFundingOverdue),
            value: summary?.awaitingFundingOverdue ?? null,
            emptyNote: "No projects recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.projectReportsOverdue),
            value: summary?.reportsOverdue ?? null,
            emptyNote: "No projects recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.newBusinessWon),
            value: newBusiness?.totalValue ?? null,
            emptyNote: "No project was created from a converted lead this period.",
          },
        ]}
  preview={(items) => <Preview
        items={items}
      />}
  figures={<>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Readout label="Active projects" value={num(summary?.active)} hint="Excludes Project close-out" />
        <Readout label="Active project value" value={money(summary?.pipelineValue)} />
        <Readout label="Projects below minimum contact" value={num(summary?.stalled)} />
        <Readout
          label="Awaiting funding too long"
          value={num(summary?.awaitingFundingOverdue)}
          hint={`Older than ${summary?.awaitingFundingMaxDays ?? 180} days`}
        />
        <Readout label="Closed out" value={num(summary?.closed)} />
        <Readout
          label="New business won"
          value={money(newBusiness?.totalValue)}
          hint="Projects from converted leads awarded this period"
        />
      </div>
<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
        <Readout
          label="Reports on time / due"
          value={`${num(summary?.reportsOnTime)} / ${num(summary?.reportsDue)}`}
          hint="Expected reports from each project's frequency over its span"
        />
        <Readout
          label="Reports overdue"
          value={num(summary?.reportsOverdue)}
          hint="Due dates with no actual submission date"
        />
      </div>
</>}
/>

<ConfirmDialog
        open={Boolean(returning)}
        title="Return to Leads?"
        message={
          returning
            ? `"${returning.opportunityName}" will move out of Active Projects and back to Leads.`
            : ""
        }
        onClose={() => setReturning(null)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => setReturning(null) },
          {
            label: "Return to Leads",
            tone: "primary",
            onClick: () => {
              if (returning) onReturnToLeads?.(returning);
            },
          },
        ]}
      />

<ConfirmDialog
        open={Boolean(removing)}
        title="Remove from list?"
        message={
          `"${removing?.opportunityName || "This project"}" will be removed.` +
          (removing && report.leads.leads.some((l) => l.id === removing.sourceLeadId)
            ? ` It came from the lead "${report.leads.leads.find((l) => l.id === removing.sourceLeadId)?.organisation}". The lead stays in Leads and is no longer linked, so saving it as Converted again creates a new project.`
            : "")
        }
        onClose={() => setRemoving(null)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => setRemoving(null) },
          {
            label: "Remove project",
            tone: "danger",
            onClick: () => {
              if (removing) change({ opportunities: data.opportunities.filter((r) => r.id !== removing.id) });
            },
          },
        ]}
      />

<ClientListPanel report={report} />

<Fieldset
        title="Active Projects register"
        description="One compact row per project; a client can have several projects. Click a row to read it, use the pencil to edit one record at a time. The active project value and the stall count are calculated from these rows - no rate is typed here."
      >
        <RegisterFilterBar
          filter={filter.filter}
          setFilter={filter.setFilter}
          onClear={filter.clear}
          showing={filter.filtered.length}
          total={data.opportunities.length}
          statuses={config.opportunityStages as string[]}
          owners={owners}
          searchLabel="Search project or client"
        />
        <RegisterControls
          blocked={Boolean(edit)}
          message={editor.blockedMessage}
          addLabel="Add project"
          onAdd={() => {
            const row = { ...blankOpportunity(), id: uid(), owner: actor };
            // Newest first, beside the button. Clearing filters keeps the blank record visible.
            filter.clear();
            change({ opportunities: [row, ...data.opportunities] });
            editor.startEdit(row, true);
          }}
        />
        <div className="flex flex-col gap-2">
          {filter.filtered.length === 0 ? (
            <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
              No projects recorded yet. Adjust the filters or add a project.
            </p>
          ) : (
            filter.filtered.map((row, index) => {
              const isEditing = editor.isEditing(row.id);
              const source = isEditing && edit ? edit.draft : row;
              const overdue = overdueReports(row);
              const progress = projectReportProgress(row);
              const fromLead = report.leads.leads.find((l) => l.id === row.sourceLeadId);
              return (
                <RecordBlock<Opportunity>
                  key={row.id}
                  row={source}
                  index={index}
                  summaryColumns={summaryColumns}
                  status={row.stage}
                  badge={row.projectStatus ? <StatusChip status={row.projectStatus} compact /> : null}
                  highlight={highlightId === row.id || editor.highlightId === row.id}
                  expanded={editor.expanded.includes(row.id) || isEditing}
                  editing={isEditing}
                  errors={isEditing ? editor.errors : []}
                  onToggle={() => editor.toggle(row.id)}
                  onEdit={() => (isEditing ? editor.discardEdit() : editor.startEdit(row))}
                  onSave={editor.saveEdit}
                  onCancel={editor.discardEdit}
                  createdAt={row.createdAt}
                  updatedAt={row.updatedAt}
                  editFields={
                    <>
                      <TextField label="Project name" value={source.opportunityName} required onChange={(v) => patchDraft({ opportunityName: v })} />
                      <TextField label="Client" value={source.client} required onChange={(v) => patchDraft({ client: v })} />
                      <TextField label="Start date" type="date" value={source.dateCreated} required onChange={(v) => patchDraft({ dateCreated: v })} />
                      <SelectField label="Stage" value={source.stage} options={config.opportunityStages as string[]} required onChange={(v) => patchDraft({ stage: v as Opportunity["stage"] })} />
                      <SelectField
                        label="Project status"
                        value={source.projectStatus ?? ""}
                        options={config.projectStatuses}
                        onChange={(v) => patchDraft({ projectStatus: v })}
                        hint="Where the project itself stands. Separate from the funding stage."
                      />
                      <NumberField
                        label="Project value"
                        prefix="R"
                        value={source.estimatedValue}
                        required={source.stage !== "Project close-out"}
                        onChange={(v) => patchDraft({ estimatedValue: v })}
                      />
                      <OwnerField value={source.owner} required suggestions={OWNER_SUGGESTIONS} onChange={(v) => patchDraft({ owner: v })} />
                      <SelectField label="Category" value={source.businessCategory ?? ""} options={config.businessCategories} onChange={(v) => patchDraft({ businessCategory: v })} />
                      <TextField label="Award date" type="date" value={source.awardDate ?? ""} onChange={(v) => patchDraft({ awardDate: v })} hint="When the work was won" />
                      <TextField
                        label="Close-out date"
                        type="date"
                        value={source.closeOutDate ?? ""}
                        onChange={(v) => patchDraft({ closeOutDate: v })}
                        hint="Optional. Once the project has reached its end."
                      />
                      <TextArea label="Notes" value={source.notes ?? ""} rows={1} onChange={(v) => patchDraft({ notes: v })} />
                      <div className="sm:col-span-2 lg:col-span-3">
                        <ProjectReportingEditor
                          reporting={
                            source.reporting ?? { frequency: config.reportFrequencies[0] ?? "Monthly", dueDates: [], submissions: [] }
                          }
                          frequencies={config.reportFrequencies}
                          reportTypes={config.reportTypes}
                          closeOutDate={source.closeOutDate}
                          onChange={(reporting) => patchDraft({ reporting })}
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <ProjectContactsEditor
                          contacts={source.contacts ?? []}
                          channels={config.contactChannels}
                          onChange={(contacts) => patchDraft({ contacts })}
                        />
                      </div>
                    </>
                  }
                  readOnly={
                    <>
                      <ReadOnlyField label="Client" value={row.client || "-"} />
                      <ReadOnlyField label="Start date" value={row.dateCreated || "-"} />
                      <ReadOnlyField label="Stage" value={<StatusChip status={row.stage} compact />} />
                      <ReadOnlyField
                        label="Project status"
                        value={row.projectStatus ? <StatusChip status={row.projectStatus} compact /> : "-"}
                      />
                      <ReadOnlyField label="Project value" value={panelValue(money(row.estimatedValue)).text} />
                      <ReadOnlyField label="Close-out date" value={row.closeOutDate || "-"} />
                      <ReadOnlyField label="Category" value={row.businessCategory || "-"} />
                      <ReadOnlyField label="Award date" value={row.awardDate || "-"} />
                      <ReadOnlyField label="Reporting frequency" value={row.reporting?.frequency || "-"} />
                      <ReadOnlyField label="Contacts logged" value={`${(row.contacts ?? []).length} in total`} />
                      <ReadOnlyField label="Notes" value={row.notes || "-"} />
                      <div className="sm:col-span-2 lg:col-span-3">
                        <ProgressBarSegmented
                          text={projectReportProgressText(progress)}
                          segments={[
                            { label: "Submitted on time", value: progress.onTime, tone: "green" },
                            { label: "Submitted late", value: progress.late, tone: "amber" },
                            { label: "Overdue", value: progress.overdue, tone: "red" },
                            { label: "Upcoming", value: progress.upcoming, tone: "grey" },
                          ]}
                        />
                      </div>
                      <div className="flex flex-col gap-1 rounded-xl bg-ink/[0.03] px-2 py-1.5 sm:col-span-2 lg:col-span-3">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">
                          Value history
                        </span>
                        {(row.valueHistory ?? []).length === 0 ? (
                          <span className="text-[11px] text-ink-soft/50">No changes recorded.</span>
                        ) : (
                          (row.valueHistory ?? []).map((change, i) => (
                            <span key={i} className="text-[11px] text-ink-soft/70">
                              R{change.value.toLocaleString("en-ZA")} · {change.changedBy} · {change.date}
                            </span>
                          ))
                        )}
                        <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
                      </div>
                      {overdue > 0 && (
                        <p className="rounded-xl border border-butter-dark/50 bg-butter/20 px-2 py-1 text-[11px] font-medium text-ink sm:col-span-2 lg:col-span-3">
                          {overdue} report{overdue === 1 ? "" : "s"} overdue: past due date with no submission date.
                        </p>
                      )}
                    </>
                  }
                  actions={
                    <>
                      {fromLead && (
                        <button
                          type="button"
                          onClick={() => onJumpToLead?.(fromLead.id)}
                          className="text-[11px] font-semibold text-ink hover:underline"
                        >
                          From lead: {fromLead.organisation}
                        </button>
                      )}
                      {row.stage === "Awaiting funding" && projectAwaitingFundingOverdue(row, config) && (
                        <button
                          type="button"
                          onClick={() => setReturning(row)}
                          className="rounded-full border border-butter-dark bg-butter/30 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-butter/50"
                        >
                          Return to Leads
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRemoving(row)}
                        className="rounded-full px-3 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    </>
                  }
                >
                  {!isEditing && <ClientHistoryPanel report={report} client={row.client} />}
                </RecordBlock>
              );
            })
          )}
        </div>
      </Fieldset>
    </SectionShell>
  );
}

/** The derived client list, with the merged client history opened from a row.
 *  Same history component the records use, so one client reads the same way
 *  wherever it is opened from. */
function ClientListPanel({ report }: { report: BdReport }) {
  const [openClient, setOpenClient] = useState<string | null>(null);
  const clients = deriveClientList(report);
  return (
    <Fieldset
      title="Client list (derived from active projects)"
      description="One row per client, even where the client has several projects. Closed-out projects are excluded."
    >
      {clients.length === 0 ? (
        <p className="text-xs text-ink-soft/50">No active projects to list.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="overflow-x-auto">
            <FilteredTable rows={clients} searchLabel="Search client list" textOf={(c) => c.client}>
{(visible) => (
<table className="w-full min-w-[20rem] text-left text-xs">
              <thead className="border-b border-ink/10 text-ink-soft/50">
                <tr>
                  <th className="py-1.5 font-medium">Client</th>
                  <th className="py-1.5 font-medium">Projects</th>
                  <th className="py-1.5 font-medium">Project value</th>
                  <th className="py-1.5 font-medium">History</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((client) => (
                  <tr key={client.client} className="border-b border-ink/5 last:border-0">
                    <td className="py-1.5 text-ink-soft/80">{client.client}</td>
                    <td className="py-1.5 text-ink-soft/70">{client.projects}</td>
                    <td className="py-1.5 text-ink-soft/70">{money(client.totalValue)}</td>
                    <td className="py-1.5">
                      <button
                        type="button"
                        aria-expanded={openClient === client.client}
                        onClick={() => setOpenClient((prev) => (prev === client.client ? null : client.client))}
                        className="rounded-full border border-ink/15 px-2 py-0.5 text-[11px] font-semibold text-ink hover:bg-ink/5"
                      >
                        {openClient === client.client ? "Hide history" : "Client history"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
)}
</FilteredTable>
          </div>
          {openClient && (
            <div className="rounded-xl border border-ink/10 bg-white px-3 py-2">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">
                Client history - {openClient}
              </p>
              <ClientHistoryList report={report} client={openClient} />
            </div>
          )}
        </div>
      )}
    </Fieldset>
  );
}
