import { useEffect, useState, type Dispatch, type ReactNode, type MutableRefObject, type SetStateAction } from "react";
import { RecordBlock, ReadOnlyField, type SummaryColumn } from "../RecordBlock";
import { RegisterFilterBar } from "../RegisterFilterBar";
import { useRegisterFilter } from "../useRegisterFilter";
import { StatusChip } from "../StatusChip";
import {
  Checkbox,
  Fieldset,
  NumberField,
  OwnerField,
  Readout,
  RecordTable,
  SelectField,
  TextArea,
  TextField,
} from "../RegisterFields";
import { NoDataNote, NotApplicableToggle, SourceTag, WarningPreview } from "../RegisterChrome";
import { ProjectContactsEditor } from "./ProjectContactsEditor";
import { ProjectReportingEditor } from "./ProjectReportingEditor";
import { ProjectTracker } from "../ProjectTracker";
import { DEMO_USERS } from "../../../data/demoData";
import { useDataStore } from "../../../data/DataStoreContext";

const OWNER_SUGGESTIONS = DEMO_USERS.filter(
  (u) => u.role === "business_development" || u.role === "business_development_marketing"
).map((u) => u.name);
import type { Kpi } from "../../../types";
import {
  BD_KPI_IDS,
  BD_SECTION_PURPOSE,
  type BdConfig,
  type BdLeadsData,
  type BdNewBusinessData,
  type BdOpportunitiesData,
  type BdProposalsData,
  type BdReport,
  type BdSectionKey,
  type Lead,
  type NewBusiness,
  type Opportunity,
  type Proposal,
} from "../../../types/businessDevelopment";
import {
  blankLead,
  blankNewBusiness,
  blankOpportunity,
  blankProposal,
} from "../../../data/businessDevelopmentSeed";
import { validateBdReport } from "../../../data/businessDevelopmentValidation";
import { formatTimestamp } from "../../../data/format";
import {
  convertedByNextAction,
  deriveClientList,
  generateBdSectionCommentary,
  leadAttention,
  overdueReports,
  previewBdStatus,
  projectAwaitingFundingOverdue,
  summariseLeads,
  summariseNewBusiness,
  summariseOpportunities,
  summariseProposals,
} from "../../../data/businessDevelopmentEngine";

/**
 * The four Business Development registers.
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
  /** Moves a Converted lead into the Active Projects register. */
  onMoveToProject?: (lead: Lead) => void;
  /** Carries a won proposal into New Business and Active Projects. */
  onCarryForward?: (proposal: Proposal) => void;
  /** Fired when a proposal becomes Won with What was won filled in. */
  onAutoCarry?: (proposal: Proposal) => void;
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
  return (
    <div className="flex flex-col gap-4">
      <SourceTag
        kind={report.dataSource?.kind === "Manual Entry" ? "Manual entry" : "Not submitted"}
        period={report.reportingPeriod}
        footnote="Typed by the Business Development office from the pipeline record"
      />
      <p className="text-[11px] text-ink-soft/50">
        Data source shows how this section's figures got here: Manual entry = typed in by a person; Analytics Import =
        loaded from website analytics (demo); Not submitted = nothing recorded yet.
      </p>
      <p className="text-xs text-ink-soft/60">{purpose}</p>
      <NotApplicableToggle checked={notApplicable} onChange={onNotApplicable} what={what} />
      {notApplicable ? (
        <NoDataNote
          what={what}
          reason="Marked Not Applicable. No KPI will be derived from this section and submission is not blocked."
        />
      ) : (
        children
      )}
    </div>
  );
}

function SectionCommentary<T extends { commentary: string; commentaryGenerated?: boolean }>({
  section,
  report,
  config,
  data,
  onChange,
  hint,
  placeholder,
}: {
  section: BdSectionKey;
  report: BdReport;
  config: BdConfig;
  data: T;
  onChange: (data: T) => void;
  hint: string;
  placeholder: string;
}) {
  const generated = generateBdSectionCommentary(report, section, config);
  return (
    <div className="flex flex-col gap-2">
      <TextArea
        label="Section commentary"
        value={data.commentary}
        onChange={(value) => onChange({ ...data, commentary: value, commentaryGenerated: false })}
        hint={hint}
        rows={2}
        placeholder={placeholder}
      />
      <button
        type="button"
        disabled={!generated}
        onClick={() => onChange({ ...data, commentary: generated, commentaryGenerated: true })}
        className="self-start rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink-soft/70 hover:bg-ink/5 disabled:opacity-40"
      >
        Regenerate summary
      </button>
    </div>
  );
}

function Preview({ items }: { items: { kpi: Kpi | undefined; value: number | null; emptyNote: string }[] }) {
  return <WarningPreview items={items} previewStatus={previewBdStatus} />;
}

// ---------------------------------------------------------------------------
// Section 1 - Leads
// ---------------------------------------------------------------------------

export interface LeadEditState {
  id: string;
  draft: Lead;
  isNew: boolean;
}

export interface LeadSectionExtra {
  edit: LeadEditState | null;
  setEdit: Dispatch<SetStateAction<LeadEditState | null>>;
  editRef?: MutableRefObject<{ save: () => boolean; discard: () => void } | null>;
}

export function LeadSection({
  report,
  data,
  onChange,
  kpis,
  config,
  actor = "Unknown",
  onMoveToProject,
  edit,
  setEdit,
  editRef,
}: SectionProps<BdLeadsData> & LeadSectionExtra) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const summary = summariseLeads(report);
  const update = (id: string, patch: Partial<Lead>) =>
    onChange({
      ...data,
      leads: data.leads.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.status !== undefined && patch.status !== r.status) {
          next.statusChanges = [
            ...(r.statusChanges ?? []),
            { from: r.status, to: patch.status, at: new Date().toISOString(), by: actor },
          ];
        }
        return next;
      }),
    });

  const owners = Array.from(new Set(data.leads.map((r) => r.owner).filter(Boolean)));
  const filter = useRegisterFilter(data.leads, {
    searchKeys: ["organisation", "contact"],
    statusKey: "status",
    ownerKey: "owner",
    dateKey: "dateReceived",
  });

  function startEdit(row: Lead, isNew = false) {
    setEdit({ id: row.id, draft: { ...row }, isNew });
    setExpanded((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));
    setErrors([]);
  }

  function patchDraft(patch: Partial<Lead>) {
    setEdit((prev) => (prev ? { ...prev, draft: { ...prev.draft, ...patch } } : prev));
  }

  function saveEdit(): boolean {
    if (!edit) return false;
    const issues = validateBdReport({ ...report, leads: { ...data, leads: [edit.draft] } }, { config }).issues.filter(
      (issue) => issue.section === "leads"
    );
    if (issues.length > 0) {
      setErrors(issues.map((issue) => issue.message.replace(/^Lead 1 - /, "")));
      return false;
    }
    update(edit.id, { ...edit.draft, updatedAt: new Date().toISOString() });
    setEdit(null);
    setErrors([]);
    return true;
  }

  function discardEdit() {
    if (edit?.isNew) onChange({ ...data, leads: data.leads.filter((r) => r.id !== edit.id) });
    setEdit(null);
    setErrors([]);
  }

  useEffect(() => {
    if (editRef) editRef.current = { save: saveEdit, discard: discardEdit };
  });

  const summaryColumns: SummaryColumn<Lead>[] = [
    { key: "organisation", label: "Organisation", render: (row) => row.organisation || "-" },
    { key: "source", label: "Source", render: (row) => row.source || "-" },
    { key: "nextAction", label: "Next action", render: (row) => row.nextAction || "-" },
    { key: "estimatedValue", label: "Estimated value", render: (row) => money(row.estimatedValue) },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
    { key: "owner", label: "Owner", render: (row) => row.owner || "-" },
  ];

  return (
    <SectionShell
      report={report}
      notApplicable={data.notApplicable}
      onNotApplicable={(notApplicable) => onChange({ ...data, notApplicable })}
      what="Lead reporting"
      purpose={BD_SECTION_PURPOSE.leads}
    >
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded(filter.filtered.map((r) => r.id))}
            className="rounded-full border border-ink/10 px-3 py-1 text-[11px] font-semibold text-ink-soft/60 hover:bg-ink/5"
          >
            Expand all
          </button>
          <button
            type="button"
            onClick={() => setExpanded([])}
            className="rounded-full border border-ink/10 px-3 py-1 text-[11px] font-semibold text-ink-soft/60 hover:bg-ink/5"
          >
            Collapse all
          </button>
          <button
            type="button"
            disabled={Boolean(edit)}
            onClick={() => {
              const row = { ...blankLead(), id: uid(), owner: actor };
              onChange({ ...data, leads: [...data.leads, row] });
              startEdit(row, true);
            }}
            className="rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5 disabled:opacity-40"
          >
            + Add lead
          </button>
          {edit && <span className="text-[11px] text-ink-soft/50">Save or cancel the open record first</span>}
        </div>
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
              const moved = report.opportunities.opportunities.some((o) => o.sourceLeadId === row.id);
              return (
                <RecordBlock<Lead>
                  key={row.id}
                  row={source}
                  index={index}
                  summaryColumns={summaryColumns}
                  status={row.status}
                  expanded={expanded.includes(row.id) || isEditing}
                  editing={isEditing}
                  errors={isEditing ? errors : []}
                  onToggle={() =>
                    setExpanded((prev) => (prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id]))
                  }
                  onEdit={() => (isEditing ? discardEdit() : startEdit(row))}
                  onSave={saveEdit}
                  onCancel={discardEdit}
                  createdAt={row.createdAt}
                  updatedAt={row.updatedAt}
                  editFields={
                    <>
                      <TextField label="Date received" type="date" value={source.dateReceived} required onChange={(v) => patchDraft({ dateReceived: v })} />
                      <TextField label="Organisation" value={source.organisation} required onChange={(v) => patchDraft({ organisation: v })} />
                      <TextField label="Contact person" value={source.contact} onChange={(v) => patchDraft({ contact: v })} />
                      <SelectField label="Source" value={source.source} options={config.leadSources as string[]} required onChange={(v) => patchDraft({ source: v } as never)} />
                      <SelectField label="Status" value={source.status} options={config.leadStatuses} required onChange={(v) => patchDraft({ status: v })} />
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
                      {note && <p className="sm:col-span-3 rounded-xl border border-butter-dark/50 bg-butter/20 px-2 py-1.5 text-[11px] font-medium text-ink">{note}</p>}
                    </>
                  }
                  actions={
                    row.status === "Converted" ? (
                      moved ? (
                        <span className="text-[11px] font-semibold text-emerald-600">Moved to Active Projects</span>
                      ) : (
                        <button type="button" onClick={() => onMoveToProject?.(row)} className="rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5">
                          Move to Active Projects
                        </button>
                      )
                    ) : (
                      <span className="text-[11px] text-ink-soft/40">Only for Converted leads</span>
                    )
                  }
                />
              );
            })
          )}
        </div>
      </Fieldset>

      <SectionCommentary
        section="leads"
        report={report}
        config={config}
        data={data}
        onChange={onChange}
        hint="What changed this period, and why"
        placeholder="Where the leads came from, and what happened to them"
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Readout label="Leads received" value={num(summary?.count)} />
        <Readout label="Converted" value={num(summary?.converted)} hint="Status = Converted" />
        <Readout label="Conversion rate" value={pct(summary?.convertedPct)} />
        <Readout label="Estimated value" value={money(summary?.estimatedValue)} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Readout
          label="Converted leads by stage reached"
          value={Object.entries(convertedByNextAction(data.leads))
            .map(([stage, count]) => `${stage}: ${count}`)
            .join(" · ")}
          hint="Meeting 1 / Meeting 2 / Meeting 3 / Proposal"
        />
      </div>

      <Preview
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
        ]}
      />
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
}: SectionProps<BdOpportunitiesData>) {
  const { trackedProjects } = useDataStore();
  const summary = summariseOpportunities(report, config);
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

  return (
    <SectionShell
      report={report}
      notApplicable={data.notApplicable}
      onNotApplicable={(notApplicable) => onChange({ ...data, notApplicable })}
      what="Active Project reporting"
      purpose={BD_SECTION_PURPOSE.opportunities}
    >
      <Fieldset
        title="Active Projects register (typed)"
        description="One row per project; a client can have several projects. The active project value and the stall count are calculated from these rows - no rate is typed here."
      >
        <RecordTable<Opportunity>
          rows={data.opportunities}
          onUpdate={update}
          onRemove={(id) => onChange({ ...data, opportunities: data.opportunities.filter((r) => r.id !== id) })}
          onAdd={() => onChange({ ...data, opportunities: [...data.opportunities, { ...blankOpportunity(), id: uid(), owner: actor }] })}
          addLabel="Add project"
          emptyText="No projects recorded yet."
          columns={[
            {
              key: "opportunityName",
              label: "Project name",
              required: true,
              render: (row, patch) => (
                <TextField
                  label="Project name"
                  value={row.opportunityName}
                  required
                  onChange={(v) => patch({ opportunityName: v } as never)}
                />
              ),
            },
            {
              key: "client",
              label: "Client",
              required: true,
              render: (row, patch) => (
                <TextField label="Client" value={row.client} required onChange={(v) => patch({ client: v } as never)} />
              ),
            },
            {
              key: "dateCreated",
              label: "Start date",
              required: true,
              render: (row, patch) => (
                <TextField
                  label="Start date"
                  type="date"
                  value={row.dateCreated}
                  required
                  onChange={(v) => patch({ dateCreated: v } as never)}
                />
              ),
            },
            {
              key: "stage",
              label: "Stage",
              required: true,
              render: (row, patch) => (
                <div className="flex flex-col gap-2">
                  <SelectField
                    label="Stage"
                    value={row.stage}
                    options={config.opportunityStages as string[]}
                    required
                    onChange={(v) => patch({ stage: v } as never)}
                  />
                  <details className="rounded-xl border border-ink/10 bg-white/50 px-2 py-1">
                    <summary className="cursor-pointer text-[11px] text-ink-soft/50">Parked fields</summary>
                    <div className="mt-2">
                      <NumberField
                        label="Probability % (parked - under review)"
                        value={row.probability ?? null}
                        onChange={(v) => patch({ probability: v } as never)}
                      />
                      <p className="mt-1 text-[10px] text-ink-soft/40">
                        Optional and ignored. No KPI or validation reads this field.
                      </p>
                    </div>
                  </details>
                </div>
              ),
            },
            {
              key: "estimatedValue",
              label: "Project value",
              render: (row, patch) => (
                <div className="flex flex-col gap-2">
                  <NumberField
                    label="Project value"
                    prefix="R"
                    value={row.estimatedValue}
                    required={row.stage !== "Project close-out"}
                    onChange={(v) => patch({ estimatedValue: v } as never)}
                  />
                  <div className="flex flex-col gap-1 rounded-xl bg-ink/[0.03] px-2 py-1.5">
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
                </div>
              ),
            },
            {
              key: "reporting",
              label: "Reporting schedule",
              wide: true,
              render: (row, patch) => {
                const overdue = overdueReports(row);
                return (
                  <div className="flex flex-col gap-2">
                    <ProjectReportingEditor
                      reporting={
                        row.reporting ?? { frequency: config.reportFrequencies[0] ?? "Monthly", dueDates: [], submissions: [] }
                      }
                      frequencies={config.reportFrequencies}
                      onChange={(reporting) => patch({ reporting } as never)}
                    />
                    {overdue > 0 && (
                      <p className="rounded-xl border border-butter-dark/50 bg-butter/20 px-2 py-1 text-[11px] font-medium text-ink">
                        {overdue} report{overdue === 1 ? "" : "s"} overdue: past due date with no submission date.
                      </p>
                    )}
                  </div>
                );
              },
            },
            {
              key: "contacts",
              label: "Funder contact log",
              wide: true,
              render: (row, patch) => (
                <ProjectContactsEditor
                  contacts={row.contacts ?? []}
                  channels={config.contactChannels}
                  onChange={(contacts) => patch({ contacts } as never)}
                />
              ),
            },
            {
              key: "owner",
              label: "Owner",
              required: true,
              render: (row, patch) => (
                <OwnerField value={row.owner} required suggestions={OWNER_SUGGESTIONS} onChange={(v) => patch({ owner: v } as never)} />
              ),
            },
            {
              key: "closeOutDate",
              label: "Close-out date",
              render: (row, patch) => (
                <div className="flex flex-col gap-2">
                  <TextField
                    label="Close-out date"
                    type="date"
                    value={row.closeOutDate ?? ""}
                    onChange={(v) => patch({ closeOutDate: v } as never)}
                    hint="Optional. Once the project has reached its end."
                  />
                  {row.stage === "Awaiting funding" && projectAwaitingFundingOverdue(row, config) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm("This removes the project from Active Projects and creates a lead.")
                        ) {
                          onReturnToLeads?.(row);
                        }
                      }}
                      className="rounded-full border border-butter-dark bg-butter/30 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-butter/50"
                    >
                      Return to Leads
                    </button>
                  )}
                </div>
              ),
            },
            {
              key: "notes",
              label: "Notes",
              render: (row, patch) => (
                <TextArea label="Notes" value={row.notes ?? ""} rows={1} onChange={(v) => patch({ notes: v } as never)} />
              ),
            },
          ]}
        />
      </Fieldset>

      <SectionCommentary
        section="opportunities"
        report={report}
        config={config}
        data={data}
        onChange={onChange}
        hint="What changed this period, and why"
        placeholder="Which projects moved, which stalled, and what happens next"
      />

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
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

      <Preview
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
        ]}
      />

      <Fieldset
        title="Client list (derived from active projects)"
        description="One row per client, even where the client has several projects. Closed-out projects are excluded."
      >
        {deriveClientList(report).length === 0 ? (
          <p className="text-xs text-ink-soft/50">No active projects to list.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[20rem] text-left text-xs">
              <thead className="border-b border-ink/10 text-ink-soft/50">
                <tr>
                  <th className="py-1.5 font-medium">Client</th>
                  <th className="py-1.5 font-medium">Projects</th>
                  <th className="py-1.5 font-medium">Project value</th>
                </tr>
              </thead>
              <tbody>
                {deriveClientList(report).map((client) => (
                  <tr key={client.client} className="border-b border-ink/5 last:border-0">
                    <td className="py-1.5 text-ink-soft/80">{client.client}</td>
                    <td className="py-1.5 text-ink-soft/70">{client.projects}</td>
                    <td className="py-1.5 text-ink-soft/70">{money(client.totalValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Fieldset>

      <ProjectTracker projects={trackedProjects} />
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Section 3 - Proposals
// ---------------------------------------------------------------------------

export function ProposalSection({
  report,
  data,
  onChange,
  kpis,
  config,
  actor = "Unknown",
  onCarryForward,
  onAutoCarry,
}: SectionProps<BdProposalsData>) {
  const summary = summariseProposals(report);
  const update = (id: string, patch: Partial<Proposal>) =>
    onChange({
      ...data,
      proposals: data.proposals.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.status !== undefined) {
          if (patch.status !== r.status) {
            next.statusChanges = [
              ...(r.statusChanges ?? []),
              { from: r.status, to: patch.status, at: new Date().toISOString(), by: actor },
            ];
          }
          next.won = patch.status === "Won" ? true : patch.status === "Lost" ? false : null;
          if (next.status === "Won" && next.whatWasWon?.trim()) onAutoCarry?.(next);
        }
        return next;
      }),
    });

  return (
    <SectionShell
      report={report}
      notApplicable={data.notApplicable}
      onNotApplicable={(notApplicable) => onChange({ ...data, notApplicable })}
      what="Proposal reporting"
      purpose={BD_SECTION_PURPOSE.proposals}
    >
      <Fieldset
        title="Proposal register (typed)"
        description="One row per proposal sent. The win rate divides by DECIDED proposals only - one still under review is not a loss - and the conversion rate divides by all of them. Neither is typed."
      >
        <RecordTable<Proposal>
          rows={data.proposals}
          onUpdate={update}
          onRemove={(id) => onChange({ ...data, proposals: data.proposals.filter((r) => r.id !== id) })}
          onAdd={() => onChange({ ...data, proposals: [...data.proposals, { ...blankProposal(), id: uid(), owner: actor }] })}
          addLabel="Add proposal"
          emptyText="No proposals recorded yet."
          columns={[
            {
              key: "client",
              label: "Client",
              required: true,
              render: (row, patch) => (
                <TextField label="Client" value={row.client} required onChange={(v) => patch({ client: v } as never)} />
              ),
            },
            {
              key: "dateSubmitted",
              label: "Date submitted",
              required: true,
              render: (row, patch) => (
                <TextField
                  label="Date submitted"
                  type="date"
                  value={row.dateSubmitted}
                  required
                  onChange={(v) => patch({ dateSubmitted: v } as never)}
                />
              ),
            },
            {
              key: "proposalValue",
              label: "Proposal value",
              render: (row, patch) => (
                <NumberField
                  label="Proposal value"
                  prefix="R"
                  value={row.proposalValue}
                  onChange={(v) => patch({ proposalValue: v } as never)}
                />
              ),
            },
            {
              key: "status",
              label: "Status",
              required: true,
              render: (row, patch) => (
                <SelectField
                  label="Status"
                  value={row.status}
                  options={config.proposalStatuses as string[]}
                  required
                  onChange={(v) => patch({ status: v } as never)}
                />
              ),
            },
            {
              key: "whatWasWon",
              label: "What was won",
              render: (row, patch) => {
                const carried =
                  report.newBusiness.newBusiness.some((n) => n.proposalId === row.id) ||
                  report.opportunities.opportunities.some((o) => o.proposalId === row.id);
                return (
                  <div className="flex flex-col gap-1.5">
                    <TextField
                      label="What was won"
                      value={row.whatWasWon ?? ""}
                      onChange={(v) => patch({ whatWasWon: v } as never)}
                    />
                    {row.status === "Won" && !row.whatWasWon?.trim() && (
                      <p className="text-[11px] text-butter-dark">
                        Enter what was won and it will be added to New Business and Active Projects automatically.
                      </p>
                    )}
                    {carried && row.status === "Won" && (
                      <p className="text-[11px] font-semibold text-emerald-600">
                        Added to New Business and Active Projects.
                      </p>
                    )}
                    {carried && row.status !== "Won" && (
                      <p className="text-[11px] text-ink-soft/60">
                        Already added to New Business and Active Projects; those rows were kept.
                      </p>
                    )}
                  </div>
                );
              },
            },
            {
              key: "won",
              label: "Marked won",
              render: (row, patch) => (
                <Checkbox
                  label="Marked won"
                  checked={row.won === true}
                  disabled={row.status !== "Won" && row.status !== "Lost"}
                  onChange={(v) => patch({ won: v } as never)}
                  hint="Derived from Won or Lost status; other statuses clear the flag."
                />
              ),
            },
            {
              key: "carryForward",
              label: "Carry forward",
              render: (row) => {
                const carried =
                  report.newBusiness.newBusiness.some((n) => n.proposalId === row.id) ||
                  report.opportunities.opportunities.some((o) => o.proposalId === row.id);
                return row.status === "Won" ? (
                  carried ? (
                    <span className="text-[11px] font-semibold text-emerald-600">Carried forward</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onCarryForward?.(row)}
                      className="rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5"
                    >
                      Carry forward
                    </button>
                  )
                ) : (
                  <span className="text-[11px] text-ink-soft/40">Only for Won proposals</span>
                );
              },
            },
            {
              key: "lostReason",
              label: "Lost reason",
              render: (row, patch) => (
                <TextField
                  label="Lost reason"
                  value={row.lostReason ?? ""}
                  onChange={(v) => patch({ lostReason: v } as never)}
                  hint="Optional for every status."
                />
              ),
            },
            {
              key: "expectedDecisionDate",
              label: "Expected decision",
              render: (row, patch) => (
                <TextField
                  label="Expected decision"
                  type="date"
                  value={row.expectedDecisionDate ?? ""}
                  onChange={(v) => patch({ expectedDecisionDate: v } as never)}
                />
              ),
            },
            {
              key: "owner",
              label: "Owner",
              required: true,
              render: (row, patch) => (
                <OwnerField value={row.owner} required suggestions={OWNER_SUGGESTIONS} onChange={(v) => patch({ owner: v } as never)} />
              ),
            },
            {
              key: "notes",
              label: "Notes",
              render: (row, patch) => (
                <TextArea label="Notes" value={row.notes ?? ""} rows={1} onChange={(v) => patch({ notes: v } as never)} />
              ),
            },
          ]}
        />
      </Fieldset>

      <SectionCommentary
        section="proposals"
        report={report}
        config={config}
        data={data}
        onChange={onChange}
        hint="What changed this period, and why"
        placeholder="Which proposals went out, which were decided, and how they went"
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Readout label="Proposals sent" value={num(summary?.total)} />
        <Readout label="Decided" value={num(summary?.decided)} hint="Won or lost" />
        <Readout label="Still open" value={num(summary?.undecided)} />
        <Readout label="Submitted value" value={money(summary?.submittedValue)} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Readout label="Win rate (decided)" value={pct(summary?.winRatePct)} />
        <Readout label="Conversion (all sent)" value={pct(summary?.conversionRatePct)} />
      </div>

      <Preview
        items={[
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.proposalsSubmitted),
            value: summary?.total ?? null,
            emptyNote: "No proposals recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.proposalWinRate),
            value: summary?.winRatePct ?? null,
            emptyNote: "No proposal has been decided yet.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.proposalConversionRate),
            value: summary?.conversionRatePct ?? null,
            emptyNote: "No proposals recorded.",
          },
        ]}
      />
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Section 4 - New Business
// ---------------------------------------------------------------------------

export function NewBusinessSection({
  report,
  data,
  onChange,
  kpis,
  config,
  actor = "Unknown",
}: SectionProps<BdNewBusinessData>) {
  const summary = summariseNewBusiness(report);
  const update = (id: string, patch: Partial<NewBusiness>) =>
    onChange({ ...data, newBusiness: data.newBusiness.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  return (
    <SectionShell
      report={report}
      notApplicable={data.notApplicable}
      onNotApplicable={(notApplicable) => onChange({ ...data, notApplicable })}
      what="New business reporting"
      purpose={BD_SECTION_PURPOSE.newBusiness}
    >
      <Fieldset
        title="New business register (typed)"
        description="One row per contract won. Value and count are kept apart: one large contract is one win, not three."
      >
        <RecordTable<NewBusiness>
          rows={data.newBusiness}
          onUpdate={update}
          onRemove={(id) => onChange({ ...data, newBusiness: data.newBusiness.filter((r) => r.id !== id) })}
          onAdd={() => onChange({ ...data, newBusiness: [...data.newBusiness, { ...blankNewBusiness(), id: uid(), owner: actor }] })}
          addLabel="Add win"
          emptyText="No new business recorded yet."
          columns={[
            {
              key: "client",
              label: "Client",
              required: true,
              render: (row, patch) => (
                <TextField label="Client" value={row.client} required onChange={(v) => patch({ client: v } as never)} />
              ),
            },
            {
              key: "businessService",
              label: "What was won",
              render: (row, patch) => (
                <TextField
                  label="What was won"
                  value={row.businessService ?? ""}
                  onChange={(v) => patch({ businessService: v } as never)}
                />
              ),
            },
            {
              key: "awardDate",
              label: "Award date",
              required: true,
              render: (row, patch) => (
                <TextField
                  label="Award date"
                  type="date"
                  value={row.awardDate}
                  required
                  onChange={(v) => patch({ awardDate: v } as never)}
                />
              ),
            },
            {
              key: "contractStartDate",
              label: "Contract start",
              render: (row, patch) => (
                <TextField
                  label="Contract start"
                  type="date"
                  value={row.contractStartDate ?? ""}
                  onChange={(v) => patch({ contractStartDate: v } as never)}
                />
              ),
            },
            {
              key: "wonValue",
              label: "Won value",
              required: true,
              render: (row, patch) => (
                <NumberField
                  label="Won value"
                  prefix="R"
                  value={row.wonValue}
                  required
                  onChange={(v) => patch({ wonValue: v } as never)}
                />
              ),
            },
            {
              key: "businessCategory",
              label: "Category",
              render: (row, patch) => (
                <SelectField
                  label="Category"
                  value={row.businessCategory ?? ""}
                  options={config.businessCategories}
                  onChange={(v) => patch({ businessCategory: v } as never)}
                />
              ),
            },
            {
              key: "owner",
              label: "Owner",
              required: true,
              render: (row, patch) => (
                <OwnerField value={row.owner} required suggestions={OWNER_SUGGESTIONS} onChange={(v) => patch({ owner: v } as never)} />
              ),
            },
            {
              key: "notes",
              label: "Notes",
              render: (row, patch) => (
                <TextArea label="Notes" value={row.notes ?? ""} rows={1} onChange={(v) => patch({ notes: v } as never)} />
              ),
            },
          ]}
        />
      </Fieldset>

      <SectionCommentary
        section="newBusiness"
        report={report}
        config={config}
        data={data}
        onChange={onChange}
        hint="What changed this period, and why"
        placeholder="What was won this period, and on what terms"
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Readout label="Contracts won" value={num(summary?.total)} />
        <Readout label="Value won" value={money(summary?.totalValue)} />
      </div>

      <Preview
        items={[
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.newBusinessWon),
            value: summary?.totalValue ?? null,
            emptyNote: "No new business recorded.",
          },
          {
            kpi: kpis.find((k) => k.id === BD_KPI_IDS.newBusinessWonCount),
            value: summary?.total ?? null,
            emptyNote: "No new business recorded.",
          },
        ]}
      />
    </SectionShell>
  );
}

