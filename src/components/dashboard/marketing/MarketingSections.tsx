import { EditableSummary } from "../EditableSummary";
import { useSectionChange } from "../useSectionChange";
import { FilteredTable } from "../FilteredTable";
import { panelValue } from "../panelContext";
import { SectionPanel } from "../SectionPanel";
import { useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  Checkbox,
  Fieldset,
  NumberField,
  Readout,
  SelectField,
  TextArea,
  TextField,
} from "../RegisterFields";
import { NoDataNote, NotApplicableToggle, SourceTag, WarningPreview } from "../RegisterChrome";
import type { Kpi } from "../../../types";
import type {
  CampaignRecord,
  EnquiryRecord,
  LeadSourceRecord,
  MarketingCampaignData,
  MarketingConfig,
  MarketingDataSource,
  MarketingEnquiryData,
  MarketingLeadData,
  MarketingPartnershipData,
  MarketingReport,
  MarketingSectionKey,
  MarketingWebsiteData,
  PartnershipRecord,
} from "../../../types/marketing";
import {
  blankCampaignRecord,
  blankEnquiryRecord,
  blankLeadSourceRecord,
  blankPartnershipRecord,
} from "../../../data/marketingSeed";
import {
  previewMarketingStatus,
  responseTimeDays,
  summariseCampaigns,
  generateMarketingSectionCommentary,
  summariseEnquiries,
  summariseLeads,
  summarisePartnerships,
  summariseWebsite,
} from "../../../data/marketingEngine";
import { BarList, DonutChart, ProgressBar } from "../../kpi/Infographics";
import { ReadoutStrip } from "../ReadoutStrip";
import { RecordBlock, ReadOnlyField, type SummaryColumn } from "../RecordBlock";
import { RegisterFilterBar } from "../RegisterFilterBar";
import { StatusChip } from "../StatusChip";
import { useRegisterFilter } from "../useRegisterFilter";
import {
  RegisterGuardNote,
  useRegisterEditor,
  type RecordEditState,
  type RegisterEditHandle,
} from "../useRegisterEditor";
import { normaliseCell, validateMarketingReport } from "../../../data/marketingValidation";
import { formatTimestamp } from "../../../data/format";
import { websiteCsvSpec } from "../../../data/marketingCsv";
import { CsvImportWizard } from "../../common/CsvImportWizard";
import { Modal } from "../../common/Modal";
import { ConfirmRemoveButton } from "../ConfirmDialog";

/**
 * The five Marketing registers.
 *
 * The same shape as the Operations and Farming sections, for the same reasons,
 * and with one rule that matters more here than anywhere else in the system:
 *
 *  NOTHING DERIVED IS TYPEABLE. There is no conversion rate input in this file.
 *  There is no enquiry count input, no cost per enquiry input, no active
 *  partnership count. In a marketing department the temptation is strongest,
 *  because a conversion rate is the number everybody wants to report and the
 *  easiest one to reach for when the register has not been filled in. So the
 *  conversion rate is computed from the enquiry rows, and where the rows cannot
 *  produce one, the KPI is left uncalculated with a reason attached rather than
 *  filled with a figure that looks like an answer.
 *
 * Each section also carries its own Not Applicable switch: "we ran no campaigns
 * this month" is a real and common fact, and it must not be recorded as an empty
 * register that blocks submission.
 */

/** Ids for newly typed rows. A timestamp alone would collide when two rows are
 *  added in the same millisecond, which a fast operator can do. */
function uid(): string {
  return `mkt-rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? "Not derivable yet" : `${v.toFixed(1)}%`;
const count = (v: number | null | undefined) =>
  v === null || v === undefined ? "None recorded" : v.toLocaleString("en-ZA");
const money = (v: number | null | undefined, symbol: string) =>
  v === null || v === undefined ? "Not derivable yet" : `${symbol}${Math.round(v).toLocaleString("en-ZA")}`;

function Commentary({
  storageKey,
  value,
  onChange,
  hint,
  generated,
}: {
  storageKey: string;
  value: string;
  onChange: (value: string) => void;
  hint: string;
  /** Present where the summary can be written from the records. A blank stored
   *  value means "keep writing it from the records". */
  generated?: string;
}) {
  return (
    <EditableSummary
      storageKey={storageKey}
      value={value || generated || ""}
      onSave={(next) => onChange(next === generated ? "" : next)}
      generated={generated}
      onRegenerate={generated === undefined ? undefined : () => onChange("")}
      hint={hint}
      placeholder="What a reader needs to know about this month"
    />
  );
}

/** The provenance tag every section carries.
 *
 *  Marketing figures are typed by people, from analytics exports, newsletters
 *  and phone calls. Nothing here is a live feed, and a reader who assumes the
 *  analytics tool writes into this register directly will read a stale number
 *  as though it were current. */
function MarketingSourceTag({ source, reportingPeriod }: { source: MarketingDataSource; reportingPeriod: string }) {
  return (
    <SourceTag
      kind={
        source.kind === "Analytics Import"
          ? "CSV import"
          : source.kind === "Manual Entry"
            ? "Manual entry"
            : "Not submitted"
      }
      period={reportingPeriod}
      detail={
        source.failedAt
          ? `Failed ${new Date(source.failedAt).toLocaleDateString("en-ZA")}: ${source.failureReason ?? "No reason recorded."}`
          : source.enteredAt
            ? `Entered ${new Date(source.enteredAt).toLocaleDateString("en-ZA")}${source.enteredBy ? ` by ${source.enteredBy}` : ""}`
            : undefined
      }
      footnote="Typed by a person, or imported from a CSV export"
    />
  );
}

export function DataSourceHint() {
  return (
    <p className="text-[11px] text-ink-soft/50">
      Data source shows how this section's figures got here: Manual entry = typed in by a person; CSV import = loaded
      from a file exported by another tool; Not submitted = nothing recorded yet.
    </p>
  );
}

function MarketingWarningPreview({
  items,
  config,
}: {
  items: { kpi: Kpi | undefined; value: number | null; emptyNote: string; label?: string }[];
  config: MarketingConfig;
}) {
  return <WarningPreview items={items} previewStatus={previewMarketingStatus} currencySymbol={config.currencySymbol} />;
}

function NotApplicable({
  checked,
  onChange,
  what,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  what: string;
}) {
  return <NotApplicableToggle checked={checked} onChange={onChange} what={what} />;
}

export interface MarketingRegisterEditProps<T> {
  edit: RecordEditState<T> | null;
  setEdit: Dispatch<SetStateAction<RecordEditState<T> | null>>;
  editRef?: MutableRefObject<RegisterEditHandle | null>;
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

/** Messages for the one record being edited. The validation engine labels
 *  issues by section and row number; the row prefix is removed because the
 *  record itself is already on screen. */
function draftIssues<T>(
  report: MarketingReport,
  data: object,
  rows: T[],
  draft: T,
  section: MarketingSectionKey,
  config: MarketingConfig
): string[] {
  const candidate = { ...report, [section]: { ...data, records: [...rows, draft] } } as MarketingReport;
  return validateMarketingReport(candidate, { config }).bySection[section].issues.map((issue) =>
    issue.message.replace(/^(Enquiry|Campaign|Lead|Partnership|Website)[^:]*\d+\s*-\s*/i, "")
  );
}

// ---------------------------------------------------------------------------
// Section 1 - Enquiries
// ---------------------------------------------------------------------------

export function EnquirySection({
  report,
  data,
  onChange,
  kpis,
  config,
  actor,
  edit,
  setEdit,
  editRef,
}: {
  report: MarketingReport;
  data: MarketingEnquiryData;
  onChange: (data: MarketingEnquiryData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
  actor: string;
} & MarketingRegisterEditProps<EnquiryRecord>) {
  const change = useSectionChange(data, onChange);
  const summary = summariseEnquiries(report);
  const update = (id: string, patch: Partial<EnquiryRecord>) =>
    onChange({
      ...data,
      records: data.records.map((r) => {
        if (r.id !== id) return r;
        if (patch.status !== undefined && patch.status !== r.status) {
          const change = { from: r.status, to: patch.status, at: new Date().toISOString(), by: actor };
          return { ...r, ...patch, statusChanges: [...(r.statusChanges ?? []), change] };
        }
        return { ...r, ...patch };
      }),
    });

  const responseTimes = data.records.map((r) => responseTimeDays(r)).filter((v): v is number => v !== null);
  const averageResponse =
    responseTimes.length > 0
      ? Math.round((responseTimes.reduce((sum, v) => sum + v, 0) / responseTimes.length) * 10) / 10
      : null;

  const enqKpi = kpis.find((k) => k.id === "kpi-enquiries");
  const convKpi = kpis.find((k) => k.id === "kpi-conversion");

  const filterFields = [
    { key: "channel", label: "Channel", options: config.enquiryChannels as string[] },
    { key: "programmeInterest", label: "Programme", options: config.programmes as string[] },
    { key: "province", label: "Province", options: config.provinces as string[] },
  ];
  const filter = useRegisterFilter(data.records, {
    searchKeys: ["firstName", "surname", "cell"],
    statusKey: "status",
    dateKey: "dateReceived",
    fields: filterFields,
  });

  const editor = useRegisterEditor<EnquiryRecord>({
    edit,
    setEdit,
    editRef,
    validate: (draft) =>
      draftIssues(
        report,
        data,
        data.records.filter((r) => r.id !== draft.id),
        draft,
        "enquiries",
        config
      ),
    // A South African cell is stored in one canonical form so the duplicate
    // check cannot miss "082..." and "+2782..." describing the same person.
    commit: (id, draft) => update(id, { ...draft, cell: normaliseCell(draft.cell ?? "") }),
    dropRow: (id) => change({ records: data.records.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  const summaryColumns: SummaryColumn<EnquiryRecord>[] = [
    {
      key: "name",
      label: "Name",
      render: (row) => [row.firstName, row.surname].filter(Boolean).join(" ") || "-",
    },
    { key: "cell", label: "Cell", render: (row) => row.cell || "-" },
    { key: "programmeInterest", label: "Programme", render: (row) => row.programmeInterest || "-" },
    { key: "channel", label: "Channel", render: (row) => row.channel || "-" },
    { key: "dateReceived", label: "Received", render: (row) => row.dateReceived || "-" },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  const statusHistory = (row: EnquiryRecord) => (
    <div className="sm:col-span-3 flex flex-col gap-1 rounded-xl bg-ink/[0.03] px-3 py-2">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Status history</span>
      {(row.statusChanges ?? []).length === 0 ? (
        <span className="text-[11px] text-ink-soft/50">No changes recorded.</span>
      ) : (
        (row.statusChanges ?? []).map((change, i) => (
          <span key={i} className="text-[11px] text-ink-soft/70">
            {change.from || "Not set"} → {change.to} · {change.by} · {new Date(change.at).toLocaleDateString("en-ZA")}
          </span>
        ))
      )}
      <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
    </div>
  );

  const sectionControls = (
<>
<MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
<DataSourceHint />
<NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => change({ notApplicable })}
        what="Enquiry reporting"
      />
</>
);

  return (
    <div className="flex flex-col gap-4">
      

      {data.notApplicable ? (<>
{sectionControls}
<NoDataNote
          what="Enquiries"
          reason="Marked Not Applicable. No enquiry KPI will be derived and submission is not blocked."
        />
</>) : (
        <>
          <SectionPanel
  summary={<Commentary storageKey="Enquiry summary"
            generated={generateMarketingSectionCommentary(report, "enquiries")}
            value={data.commentary}
            onChange={(v) => change({ commentary: v })}
            hint="What changed this month, and why"
          />}
  previewStatus={previewMarketingStatus}
  items={[
              { kpi: enqKpi, value: summary?.total ?? null, emptyNote: "No enquiries recorded.", label: "Student (Training) Enquiries" },
              {
                kpi: convKpi,
                value: summary?.reportableConversionRatePct ?? null,
                emptyNote: "No outcomes recorded, so no rate to calculate.",
                label: "Enquiry to Enrolment Conversion",
              },
            ]}
  preview={(items) => <MarketingWarningPreview
            config={config}
            items={items}
          />}
  figures={<>
<ReadoutStrip
            chips={[
              { label: "Enquiries recorded", value: count(summary?.total) },
              { label: "Converted", value: count(summary?.converted) },
              {
                label: "Conversion rate",
                value: pct(summary?.conversionRatePct),
                hint: summary?.conversionRatePct === null || summary?.conversionRatePct === undefined ? "Not derivable yet" : undefined,
              },
              { label: "Still deciding", value: count(summary?.open), hint: "Not a failure, just unresolved" },
            ]}
          />
<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Readout label="Excluding duplicates" value={count(summary?.totalExcludingDuplicates)} />
            <Readout label="Duplicates excluded" value={count(summary?.duplicates)} />
            <Readout label="Unverifiable contacts" value={count(summary?.unverifiable)} />
            <Readout label="Reportable rate" value={pct(summary?.reportableConversionRatePct)} />
          </div>
<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Readout
              label="Average days to first contact"
              value={
                averageResponse === null
                  ? "Not derivable yet"
                  : `${averageResponse.toLocaleString("en-ZA", { maximumFractionDigits: 1 })} days`
              }
              hint="From New to first Contacted, from the status history on each enquiry"
            />
          </div>
</>}
/>

{sectionControls}

{summary && summary.outcomesRecorded === 0 && (
            <NoDataNote
              what="Conversion rate"
              reason={`No outcome has been recorded for any of the ${summary.totalExcludingDuplicates} enquiries. Reporting 0% would say every enquiry failed, which is not what is known, so the KPI will be left uncalculated.`}
            />
          )}

<Fieldset
            title="Enquiry register"
            description="One compact row per person who asked about a programme. The outcome is what makes the conversion rate derivable, so an open enquiry stays blank rather than being guessed at."
          >
            <RegisterFilterBar
              filter={filter.filter}
              setFilter={filter.setFilter}
              onClear={filter.clear}
              showing={filter.filtered.length}
              total={data.records.length}
              statuses={config.enquiryStatuses as string[]}
              fields={filterFields}
              searchLabel="Search name or cell"
            />
            <RegisterControls
              blocked={Boolean(edit)}
              message={editor.blockedMessage}
              addLabel="Add enquiry"
              onAdd={() => {
                const row = {
                  ...blankEnquiryRecord(),
                  id: uid(),
                  createdAt: new Date().toISOString(),
                };
                // Newest first, beside the button. Clearing filters keeps the blank record visible.
                filter.clear();
                change({ records: [row, ...data.records] });
                editor.startEdit(row, true);
              }}
            />
            <div className="flex flex-col gap-2">
              {filter.filtered.length === 0 ? (
                <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
                  No enquiries recorded yet. Adjust the filters or add an enquiry.
                </p>
              ) : (
                filter.filtered.map((row, index) => {
                  const isEditing = editor.isEditing(row.id);
                  const source = isEditing && edit ? edit.draft : row;
                  return (
                    <RecordBlock<EnquiryRecord>
                      key={row.id}
                      row={source}
                      index={index}
                      summaryColumns={summaryColumns}
                      status={row.status}
                      highlight={editor.highlightId === row.id}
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
                          <div className="sm:col-span-3 flex flex-col gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Person</p>
                            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                              <TextField label="First name" value={source.firstName ?? ""} required onChange={(v) => patchDraft({ firstName: v })} />
                              <TextField label="Surname" value={source.surname ?? ""} required onChange={(v) => patchDraft({ surname: v })} />
                              <TextField label="Cell number" value={source.cell ?? ""} required onChange={(v) => patchDraft({ cell: v })} hint="0XXXXXXXXX or +27XXXXXXXXX" />
                              <TextField label="Email" value={source.email ?? ""} onChange={(v) => patchDraft({ email: v })} />
                              <SelectField label="Province" value={source.province} options={config.provinces} onChange={(v) => patchDraft({ province: v })} />
                            </div>
                          </div>
                          <div className="sm:col-span-3 flex flex-col gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Enquiry</p>
                            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                              <SelectField label="Channel" value={source.channel} options={config.enquiryChannels} required onChange={(v) => patchDraft({ channel: v })} />
                              <TextField label="Date received" type="date" value={source.dateReceived} required onChange={(v) => patchDraft({ dateReceived: v })} />
                              <SelectField label="Programme of interest" value={source.programmeInterest} options={config.programmes} required onChange={(v) => patchDraft({ programmeInterest: v })} />
                              <SelectField label="Course of interest" value={source.courseOfInterest ?? ""} options={config.courses} blankLabel={config.courses.length === 0 ? "No courses added yet" : "Not set"} blankDisabled={config.courses.length === 0} onChange={(v) => patchDraft({ courseOfInterest: v })} hint="Courses are added in Administration." />
                              <SelectField label="Status" value={source.status} options={config.enquiryStatuses} required onChange={(v) => patchDraft({ status: v })} />
                              <SelectField label="Outcome" value={source.outcome} options={config.enquiryOutcomes} onChange={(v) => patchDraft({ outcome: v })} hint="Leave blank while the enquiry is still open." />
                              <TextField label="Outcome date" type="date" value={source.outcomeDate} onChange={(v) => patchDraft({ outcomeDate: v })} />
                            </div>
                          </div>
                          <div className="sm:col-span-3 flex flex-col gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Follow-up</p>
                            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                              <Checkbox label="Contact details verified" checked={source.contactVerified} onChange={(v) => patchDraft({ contactVerified: v })} hint="An unverified contact is excluded from the reportable conversion rate." />
                              <TextField label="Handled by" value={source.handledBy} onChange={(v) => patchDraft({ handledBy: v })} />
                              <TextArea label="Notes" value={source.notes} onChange={(v) => patchDraft({ notes: v })} rows={1} placeholder="Name the campaign here if the enquiry came from one" />
                            </div>
                          </div>
                        </>
                      }
                      readOnly={
                        <>
                          <ReadOnlyField label="Name" value={[source.firstName, source.surname].filter(Boolean).join(" ") || "-"} />
                          <ReadOnlyField label="Cell" value={source.cell || "-"} />
                          <ReadOnlyField label="Email" value={source.email || "-"} />
                          <ReadOnlyField label="Channel" value={source.channel || "-"} />
                          <ReadOnlyField label="Programme" value={source.programmeInterest || "-"} />
                          <ReadOnlyField label="Course" value={source.courseOfInterest || "-"} />
                          <ReadOnlyField label="Province" value={source.province || "-"} />
                          <ReadOnlyField label="Status" value={<StatusChip status={source.status} compact />} />
                          <ReadOnlyField label="Outcome" value={source.outcome || "-"} />
                          <ReadOnlyField label="Outcome date" value={source.outcomeDate || "-"} />
                          <ReadOnlyField label="Contact verified" value={source.contactVerified ? "Yes" : "No"} />
                          <ReadOnlyField label="Handled by" value={source.handledBy || "-"} />
                          <ReadOnlyField label="Notes" value={source.notes || "-"} />
                        </>
                      }
                      actions={
                        <ConfirmRemoveButton
                          label="Remove"
                          name={`enquiry from ${[row.firstName, row.surname].filter(Boolean).join(" ") || "unknown"}`}
                          onConfirm={() => change({ records: data.records.filter((r) => r.id !== row.id) })}
                        />
                      }
                    >
                      {!isEditing && statusHistory(row)}
                    </RecordBlock>
                  );
                })
              )}
            </div>
          </Fieldset>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 2 - Campaigns
// ---------------------------------------------------------------------------

export function CampaignSection({
  report,
  data,
  onChange,
  kpis,
  config,
  edit,
  setEdit,
  editRef,
}: {
  report: MarketingReport;
  data: MarketingCampaignData;
  onChange: (data: MarketingCampaignData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
} & MarketingRegisterEditProps<CampaignRecord>) {
  const change = useSectionChange(data, onChange);
  const summary = summariseCampaigns(report);
  const update = (id: string, patch: Partial<CampaignRecord>) =>
    change({ records: data.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const filterFields = [
    { key: "channel", label: "Channel", options: config.campaignChannels as string[] },
  ];
  const filter = useRegisterFilter(data.records, {
    searchKeys: ["name", "notes"],
    statusKey: "status",
    dateKey: "startDate",
    fields: filterFields,
  });
  const editor = useRegisterEditor<CampaignRecord>({
    edit,
    setEdit,
    editRef,
    validate: (draft) =>
      draftIssues(
        report,
        data,
        data.records.filter((r) => r.id !== draft.id),
        draft,
        "campaigns",
        config
      ),
    commit: (id, draft) => update(id, draft),
    dropRow: (id) => change({ records: data.records.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  const summaryColumns: SummaryColumn<CampaignRecord>[] = [
    { key: "name", label: "Campaign", render: (row) => row.name || "-" },
    { key: "channel", label: "Channel", render: (row) => row.channel || "-" },
    { key: "status", label: "Status", render: (row) => row.status || "-" },
    { key: "startDate", label: "Start", render: (row) => row.startDate || "-" },
    { key: "reach", label: "Reach", render: (row) => panelValue(count(row.reach)).text },
    { key: "spend", label: "Spend", render: (row) => panelValue(money(row.spend, config.currencySymbol)).text },
  ];

  // One view of the same records by channel: the donut counts campaigns, the
  // bar list totals reach. Both are computed here and never typed.
  const byChannel = new Map<string, { campaigns: number; reach: number }>();
  for (const row of data.records) {
    const channel = row.channel || "Unspecified";
    const entry = byChannel.get(channel) ?? { campaigns: 0, reach: 0 };
    entry.campaigns += 1;
    entry.reach += row.reach ?? 0;
    byChannel.set(channel, entry);
  }
  const channelSlices = [...byChannel.entries()].map(([channel, v]) => ({ label: channel, value: v.campaigns }));
  const reachItems = [...byChannel.entries()].map(([channel, v]) => ({ label: channel, value: v.reach }));

  /** The "Set a reach target" prompt focuses the target input in the register
   *  rather than inventing a number on the operator's behalf. */
  function focusReachTarget() {
    const input = Array.from(document.querySelectorAll<HTMLInputElement>('input[type="number"]')).find((el) =>
      el.closest("label")?.textContent?.includes("Reach target")
    );
    if (!input) return;
    input.focus();
    if (typeof input.scrollIntoView === "function") input.scrollIntoView({ block: "center" });
  }

  const today = new Date().getTime();

  const sectionControls = (
<>
<MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
<DataSourceHint />
<NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => change({ notApplicable })}
        what="Campaign reporting"
      />
</>
);

  return (
    <div className="flex flex-col gap-4">
      

      {data.notApplicable ? (<>
{sectionControls}
<NoDataNote
          what="Campaigns"
          reason="Marked Not Applicable. No campaign KPI will be derived and submission is not blocked."
        />
</>) : (
        <>
          <SectionPanel
  summary={<Commentary storageKey="Campaign summary"
            generated={generateMarketingSectionCommentary(report, "campaigns")}
            value={data.commentary}
            onChange={(v) => change({ commentary: v })}
            hint="What the campaigns were for and whether they worked"
          />}
  previewStatus={previewMarketingStatus}
  items={[
              {
                kpi: kpis.find((k) => k.id === "kpi-campaigns-delivered"),
                value: summary?.completed ?? null,
                emptyNote: "No completed campaigns.",
                label: "Campaigns Delivered",
              },
            ]}
  preview={(items) => <MarketingWarningPreview
            config={config}
            items={items}
          />}
  figures={<>
      <ReadoutStrip
        chips={[
          { label: "Campaigns", value: data.records.length },
          { label: "Total reach", value: data.records.reduce((s, r) => s + (r.reach ?? 0), 0) },
          { label: "Reach target", value: data.records.reduce((s, r) => s + (r.reachTarget ?? 0), 0) },
        ]}
        details={
          <div className="flex flex-col gap-3">
            <ProgressBar
              label="Reach against target"
              value={data.records.reduce((s, r) => s + (r.reach ?? 0), 0)}
              target={data.records.reduce((s, r) => s + (r.reachTarget ?? 0), 0)}
            />
          </div>
        }
      />
<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Readout label="Completed" value={count(summary?.completed)} />
            <Readout label="Active" value={count(summary?.active)} />
            <Readout label="Planned" value={count(summary?.planned)} />
            <Readout label="Cancelled" value={count(summary?.cancelled)} />
          </div>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Readout label="Total spend" value={money(summary?.totalSpend, config.currencySymbol)} />
            <Readout label="Total budget" value={money(summary?.totalBudget, config.currencySymbol)} />
            <Readout
              label="Over budget"
              value={count(summary?.overBudget?.length)}
              hint={summary?.overBudget?.length ? summary.overBudget.map((o) => o.name).join(", ") : undefined}
            />
          </div>
<Fieldset title="Performance" description="Engagement recorded for each campaign, regardless of channel.">
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              <Readout label="Total engagement" value={count((summary?.totalLikes ?? 0) + (summary?.totalComments ?? 0) + (summary?.totalShares ?? 0))} />
            </div>
          </Fieldset>
<Fieldset
            title="Cost per enquiry (derived)"
            description="Calculated only where the enquiry register names this campaign. Where nothing is attributed, that is stated rather than divided by zero."
          >
            {summary && summary.costPerEnquiry.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {summary.costPerEnquiry.map((c) => (
                  <Readout
                    key={c.name}
                    label={c.name}
                    value={money(c.cost, config.currencySymbol)}
                    hint={`${count(c.enquiries)} enquiries`}
                  />
                ))}
              </div>
            ) : (
              <NoDataNote
                what="Cost per enquiry"
                reason="No campaign is named on any enquiry, so no cost per enquiry can be derived. Reference the campaign name in the enquiry notes."
              />
            )}
            {summary && summary.unattributed.length > 0 && (
              <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2">
                <p className="text-xs font-semibold text-amber-800">Spend with no attributed enquiries</p>
                <ul className="mt-1 list-inside list-disc text-[11px] text-amber-700">
                  {summary.unattributed.map((u) => (
                    <li key={u.name}>
                      {u.name}: {money(u.spend, config.currencySymbol)} spent, nothing attributed
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Fieldset>
</>}
/>

{sectionControls}

<Fieldset title="Campaign mix" description="Counted from the campaign register. No figure here is typed.">
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold text-ink">Campaigns by channel group</p>
                <DonutChart slices={channelSlices} title="Campaigns by channel group" />
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-ink">Reach by channel group</p>
                <BarList items={reachItems} title="Reach by channel group" />
              </div>
            </div>
          </Fieldset>

<Fieldset
            title="Campaign register (typed)"
            description="One row per campaign. Spend is recorded here and the enquiries it produced are recorded on the enquiry register with the campaign named, which is what makes cost per enquiry derivable instead of typed."
          >
            <RegisterFilterBar
              filter={filter.filter}
              setFilter={filter.setFilter}
              onClear={filter.clear}
              showing={filter.filtered.length}
              total={data.records.length}
              statuses={config.campaignStatuses as string[]}
              fields={filterFields}
              searchLabel="Search campaign"
            />
            <RegisterControls
              blocked={Boolean(edit)}
              message={editor.blockedMessage}
              addLabel="Add campaign"
              onAdd={() => {
                const row = { ...blankCampaignRecord(), id: uid(), createdAt: new Date().toISOString() };
                // Newest first, beside the button. Clearing filters keeps the blank record visible.
                filter.clear();
                change({ records: [row, ...data.records] });
                editor.startEdit(row, true);
              }}
            />
            <div className="flex flex-col gap-2">
              {filter.filtered.length === 0 ? (
                <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
                  No campaigns recorded yet. Adjust the filters or add a campaign.
                </p>
              ) : (
                filter.filtered.map((row, index) => {
                  const isEditing = editor.isEditing(row.id);
                  const source = isEditing && edit ? edit.draft : row;
                  const campaignStart = row.startDate ? new Date(row.startDate).getTime() : NaN;
                  const campaignEnd = row.endDate ? new Date(row.endDate).getTime() : NaN;
                  const elapsed =
                    Number.isFinite(campaignStart) && Number.isFinite(campaignEnd) && campaignEnd > campaignStart
                      ? Math.min(1, Math.max(0, (today - campaignStart) / (campaignEnd - campaignStart)))
                      : NaN;
                  return (
                    <RecordBlock<CampaignRecord>
                      key={row.id}
                      row={source}
                      index={index}
                      summaryColumns={summaryColumns}
                      status={row.status}
                      highlight={editor.highlightId === row.id}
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
                          <div className="sm:col-span-3 flex flex-col gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Campaign</p>
                            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                              <TextField label="Campaign name" value={source.name} required onChange={(v) => patchDraft({ name: v })} hint="Referenced by the enquiry register." />
                              <SelectField label="Channel" value={source.channel} options={config.campaignChannels} required onChange={(v) => patchDraft({ channel: v })} />
                              <SelectField label="Status" value={source.status} options={config.campaignStatuses} required onChange={(v) => patchDraft({ status: v })} />
                              <TextField label="Start date" type="date" value={source.startDate} required onChange={(v) => patchDraft({ startDate: v })} />
                              <TextField label="End date" type="date" value={source.endDate} onChange={(v) => patchDraft({ endDate: v })} hint="Required once the campaign has completed." />
                            </div>
                          </div>
                          <div className="sm:col-span-3 flex flex-col gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Spend and reach</p>
                            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                              <NumberField label="Budget" value={source.budget} onChange={(v) => patchDraft({ budget: v })} suffix={config.currencySymbol} />
                              <NumberField label="Spend" value={source.spend} onChange={(v) => patchDraft({ spend: v })} suffix={config.currencySymbol} hint="Actual, not committed." />
                              <NumberField label="Reach" value={source.reach} onChange={(v) => patchDraft({ reach: v })} />
                              <NumberField label="Reach target" value={source.reachTarget ?? null} onChange={(v) => patchDraft({ reachTarget: v })} />
                              <button
                                type="button"
                                onClick={focusReachTarget}
                                className="self-end rounded-full border border-ink/15 px-3 py-1.5 text-[11px] font-semibold text-ink hover:bg-ink/5"
                              >
                                Go to Reach target
                              </button>
                            </div>
                          </div>
                          <div className="sm:col-span-3 flex flex-col gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Engagement</p>
                            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                              <NumberField label="Impressions" value={source.impressions ?? null} onChange={(v) => patchDraft({ impressions: v })} />
                              <NumberField label="Clicks" value={source.clicks ?? null} onChange={(v) => patchDraft({ clicks: v })} />
                              <NumberField label="Video views" value={source.videoViews ?? null} onChange={(v) => patchDraft({ videoViews: v })} />
                              <NumberField label="Followers gained" value={source.followersGained ?? null} onChange={(v) => patchDraft({ followersGained: v })} />
                              <NumberField label="Likes (total)" value={source.likes ?? null} onChange={(v) => patchDraft({ likes: v })} />
                              <NumberField label="Comments (total)" value={source.comments ?? null} onChange={(v) => patchDraft({ comments: v })} />
                              <NumberField label="Retweets / shares (total)" value={source.shares ?? null} onChange={(v) => patchDraft({ shares: v })} />
                            </div>
                          </div>
                        </>
                      }
                      readOnly={
                        <>
                          <ReadOnlyField label="Channel" value={source.channel || "-"} />
                          <ReadOnlyField label="Start date" value={source.startDate || "-"} />
                          <ReadOnlyField label="End date" value={source.endDate || "-"} />
                          <ReadOnlyField label="Budget" value={panelValue(money(source.budget, config.currencySymbol)).text} />
                          <ReadOnlyField label="Spend" value={panelValue(money(source.spend, config.currencySymbol)).text} />
                          <ReadOnlyField label="Reach" value={panelValue(count(source.reach)).text} />
                          <ReadOnlyField label="Reach target" value={panelValue(count(source.reachTarget)).text} />
                          <ReadOnlyField label="Impressions" value={panelValue(count(source.impressions)).text} />
                          <ReadOnlyField label="Clicks" value={panelValue(count(source.clicks)).text} />
                          <ReadOnlyField label="Likes" value={panelValue(count(source.likes)).text} />
                          <ReadOnlyField label="Comments" value={panelValue(count(source.comments)).text} />
                          <ReadOnlyField label="Shares" value={panelValue(count(source.shares)).text} />
                        </>
                      }
                      actions={
                        <ConfirmRemoveButton
                          label="Remove"
                          name={`campaign "${row.name || "untitled"}"`}
                          onConfirm={() => change({ records: data.records.filter((r) => r.id !== row.id) })}
                        />
                      }
                    >
                      <div className="sm:col-span-3 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-3">
                        {row.reachTarget !== null && row.reachTarget !== undefined ? (
                          <ProgressBar label="Reach vs target" value={row.reach ?? 0} target={row.reachTarget} />
                        ) : (
                          <p className="self-center text-[11px] text-ink-soft/50">Set a reach target to see a progress bar.</p>
                        )}
                        {row.budget !== null && row.spend !== null ? (
                          <ProgressBar label="Spend vs budget" value={row.spend} target={row.budget} />
                        ) : (
                          <p className="self-center text-[11px] text-ink-soft/50">Spend and budget are needed for a spend bar.</p>
                        )}
                        {Number.isFinite(elapsed) ? (
                          <ProgressBar label="Time elapsed" value={Math.round(elapsed * 100)} target={100} />
                        ) : (
                          <p className="self-center text-[11px] text-ink-soft/50">Start and end dates are needed for a time bar.</p>
                        )}
                      </div>
                    </RecordBlock>
                  );
                })
              )}
            </div>

          </Fieldset>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 3 - Lead generation and conversion
// ---------------------------------------------------------------------------

export function LeadSection({
  report,
  data,
  onChange,
  kpis,
  config,
  edit,
  setEdit,
  editRef,
}: {
  report: MarketingReport;
  data: MarketingLeadData;
  onChange: (data: MarketingLeadData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
} & MarketingRegisterEditProps<LeadSourceRecord>) {
  const change = useSectionChange(data, onChange);
  const summary = summariseLeads(report);
  const update = (id: string, patch: Partial<LeadSourceRecord>) =>
    change({ records: data.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const filter = useRegisterFilter(data.records, {
    searchKeys: ["source", "period", "notes"],
    dateKey: "period",
  });

  const editor = useRegisterEditor<LeadSourceRecord>({
    edit,
    setEdit,
    editRef,
    validate: (draft) => draftIssues(report, data, data.records, draft, "leads", config),
    commit: (id, draft) => update(id, draft),
    dropRow: (id) => change({ records: data.records.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  const summaryColumns: SummaryColumn<LeadSourceRecord>[] = [
    { key: "source", label: "Source", render: (row) => row.source || "-" },
    { key: "period", label: "Period", render: (row) => row.period || "-" },
    { key: "generated", label: "Generated", render: (row) => panelValue(count(row.leadsGenerated)).text },
    { key: "qualified", label: "Qualified", render: (row) => panelValue(count(row.leadsQualified)).text },
    { key: "converted", label: "Converted", render: (row) => panelValue(count(row.leadsConverted)).text },
    { key: "spend", label: "Spend", render: (row) => panelValue(money(row.spend, config.currencySymbol)).text },
  ];

  const sectionControls = (
<>
<MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
<DataSourceHint />
<NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => change({ notApplicable })}
        what="Lead generation reporting"
      />
</>
);

  return (
    <div className="flex flex-col gap-4">
      

      {data.notApplicable ? (<>
{sectionControls}
<NoDataNote
          what="Lead generation"
          reason="Marked Not Applicable. No lead KPI will be derived and submission is not blocked."
        />
</>) : (
        <>
          <SectionPanel
  summary={<Commentary storageKey="Lead summary"
            value={data.commentary}
            onChange={(v) => change({ commentary: v })}
            hint="Which sources worked and which wasted money"
          />}
  previewStatus={previewMarketingStatus}
  items={[
              {
                kpi: kpis.find((k) => k.id === "kpi-leads-generated"),
                value: summary?.generated ?? null,
                emptyNote: "No leads recorded.",
                label: "Leads Generated",
              },
              {
                kpi: kpis.find((k) => k.id === "kpi-lead-conversion-rate"),
                value: summary?.conversionRatePct ?? null,
                emptyNote: "No leads generated, so there is no rate.",
                label: "Lead Conversion Rate",
              },
            ]}
  preview={(items) => <MarketingWarningPreview
            config={config}
            items={items}
          />}
  figures={<>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Readout label="Leads generated" value={count(summary?.generated)} />
            <Readout label="Qualified" value={count(summary?.qualified)} />
            <Readout label="Converted" value={count(summary?.converted)} />
            <Readout label="Spend" value={money(summary?.totalSpend, config.currencySymbol)} />
          </div>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Readout label="Conversion rate" value={pct(summary?.conversionRatePct)} hint="Converted of generated" />
            <Readout
              label="Qualification rate"
              value={pct(summary?.qualificationRatePct)}
              hint="Qualified of generated"
            />
            <Readout
              label="Cost per lead"
              value={
                summary?.generated && summary.totalSpend !== null
                  ? money(summary.totalSpend / summary.generated, config.currencySymbol)
                  : "Not derivable yet"
              }
              hint="Spend of generated leads"
            />
          </div>
{summary?.bestSource && summary?.worstSource && (
            <div className="grid grid-cols-2 gap-3">
              <Readout
                label="Best source"
                value={summary.bestSource ?? "Not derivable yet"}
                hint={pct(summary.bySource.find((b) => b.source === summary.bestSource)?.ratePct)}
              />
              <Readout
                label="Weakest source"
                value={summary.worstSource ?? "Not derivable yet"}
                hint={pct(summary.bySource.find((b) => b.source === summary.worstSource)?.ratePct)}
              />
            </div>
          )}
</>}
/>

{sectionControls}

{summary && summary.inconsistent.length > 0 && (
            <div className="rounded-xl bg-rose-50 px-3 py-2">
              <p className="text-xs font-semibold text-rose-800">The funnel does not add up</p>
              <ul className="mt-1 list-inside list-disc text-[11px] text-rose-700">
                {summary.inconsistent.map((i) => (
                  <li key={i.id}>
                    {i.source || "Unnamed source"}: {count(i.leadsConverted)} converted of{" "}
                    {count(i.leadsGenerated)} generated
                  </li>
                ))}
              </ul>
            </div>
          )}

<Fieldset
            title="Lead register"
            description="One compact row per source per period, with the three counts that make a funnel: generated, qualified, converted. The rates are calculated from these, and the ordering is checked, because a funnel where more leads convert than were generated is a typing mistake rather than a result."
          >
            <RegisterFilterBar
              filter={filter.filter}
              setFilter={filter.setFilter}
              onClear={filter.clear}
              showing={filter.filtered.length}
              total={data.records.length}
              searchLabel="Search source or period"
            />
            <RegisterControls
              blocked={Boolean(edit)}
              message={editor.blockedMessage}
              addLabel="Add lead source"
              onAdd={() => {
                const row = { ...blankLeadSourceRecord(), id: uid() };
                // Newest first, beside the button. Clearing filters keeps the blank record visible.
                filter.clear();
                change({ records: [row, ...data.records] });
                editor.startEdit(row, true);
              }}
            />
            <div className="flex flex-col gap-2">
              {filter.filtered.length === 0 ? (
                <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
                  No lead sources recorded yet. Adjust the filters or add a lead source.
                </p>
              ) : (
                filter.filtered.map((row, index) => {
                  const isEditing = edit?.id === row.id;
                  const source = isEditing ? edit.draft : row;
                  return (
                    <RecordBlock<LeadSourceRecord>
                      key={row.id}
                      row={source}
                      index={index}
                      highlight={editor.highlightId === row.id}
                      summaryColumns={summaryColumns}
                      expanded={editor.expanded.includes(row.id) || isEditing}
                      editing={isEditing}
                      errors={isEditing ? editor.errors : []}
                      onToggle={() => editor.toggle(row.id)}
                      onEdit={() => (isEditing ? editor.discardEdit() : editor.startEdit(row))}
                      onSave={editor.saveEdit}
                      onCancel={editor.discardEdit}
                      createdAt={row.createdAt}
                      editFields={
                        <>
                          <SelectField label="Source" value={source.source} options={config.leadSources} required onChange={(v) => patchDraft({ source: v } as never)} />
                          <TextField label="Period" value={source.period} required onChange={(v) => patchDraft({ period: v })} placeholder="2026-09" />
                          <NumberField label="Leads generated" value={source.leadsGenerated} required onChange={(v) => patchDraft({ leadsGenerated: v })} />
                          <NumberField label="Leads qualified" value={source.leadsQualified} onChange={(v) => patchDraft({ leadsQualified: v })} />
                          <NumberField label="Leads converted" value={source.leadsConverted} onChange={(v) => patchDraft({ leadsConverted: v })} />
                          <NumberField label="Spend" value={source.spend} suffix={config.currencySymbol} onChange={(v) => patchDraft({ spend: v })} />
                          <TextArea label="Notes" value={source.notes} rows={1} onChange={(v) => patchDraft({ notes: v })} />
                        </>
                      }
                      readOnly={
                        <>
                          <ReadOnlyField label="Period" value={row.period || "-"} />
                          <ReadOnlyField label="Leads generated" value={panelValue(count(row.leadsGenerated)).text} />
                          <ReadOnlyField label="Leads qualified" value={panelValue(count(row.leadsQualified)).text} />
                          <ReadOnlyField label="Leads converted" value={panelValue(count(row.leadsConverted)).text} />
                          <ReadOnlyField label="Spend" value={panelValue(money(row.spend, config.currencySymbol)).text} />
                          <ReadOnlyField label="Notes" value={row.notes || "-"} />
                        </>
                      }
                      actions={
                        <ConfirmRemoveButton
                          label="Remove"
                          name={`lead source "${row.source || "untitled"}"`}
                          onConfirm={() => change({ records: data.records.filter((r) => r.id !== row.id) })}
                        />
                      }
                    />
                  );
                })
              )}
            </div>
          </Fieldset>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 4 - Partnerships
// ---------------------------------------------------------------------------

export function PartnershipSection({
  report,
  data,
  onChange,
  kpis,
  config,
  today = new Date(),
  edit,
  setEdit,
  editRef,
}: {
  report: MarketingReport;
  data: MarketingPartnershipData;
  onChange: (data: MarketingPartnershipData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
  today?: Date;
} & MarketingRegisterEditProps<PartnershipRecord>) {
  const change = useSectionChange(data, onChange);
  const summary = summarisePartnerships(report, today);
  const update = (id: string, patch: Partial<PartnershipRecord>) =>
    change({ records: data.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const filter = useRegisterFilter(data.records, {
    searchKeys: ["partner", "contactPerson", "notes"],
    statusKey: "status",
    dateKey: "startDate",
  });

  const editor = useRegisterEditor<PartnershipRecord>({
    edit,
    setEdit,
    editRef,
    validate: (draft) => draftIssues(report, data, data.records, draft, "partnerships", config),
    commit: (id, draft) => update(id, draft),
    dropRow: (id) => change({ records: data.records.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  const summaryColumns: SummaryColumn<PartnershipRecord>[] = [
    {
      key: "partner",
      label: "Partner",
      render: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{row.partner || "-"}</span>
          {row.contactPerson && <span className="truncate text-[10px] font-normal text-ink-soft/50">{row.contactPerson}</span>}
        </span>
      ),
    },
    { key: "type", label: "Type", render: (row) => row.type || "-" },
    { key: "startDate", label: "Started", render: (row) => row.startDate || "-" },
    { key: "value", label: "Value", render: (row) => panelValue(money(row.value, config.currencySymbol)).text },
    { key: "contribution", label: "Contribution", render: (row) => row.contribution || "-" },
  ];

  const sectionControls = (
<>
<MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
<DataSourceHint />
<NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => change({ notApplicable })}
        what="Partnership reporting"
      />
</>
);

  return (
    <div className="flex flex-col gap-4">
      

      {data.notApplicable ? (<>
{sectionControls}
<NoDataNote
          what="Partnerships"
          reason="Marked Not Applicable. No partnership KPI will be derived and submission is not blocked."
        />
</>) : (
        <>
          <SectionPanel
  summary={<Commentary storageKey="Partnership summary"
            value={data.commentary}
            onChange={(v) => change({ commentary: v })}
            hint="What each partner actually did this month"
          />}
  previewStatus={previewMarketingStatus}
  items={[
              {
                kpi: kpis.find((k) => k.id === "kpi-active-partnerships"),
                value: summary?.active ?? null,
                emptyNote: "No active partnerships.",
                label: "Active Partnerships",
              },
            ]}
  preview={(items) => <MarketingWarningPreview
            config={config}
            items={items}
          />}
  figures={<>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Readout label="Active" value={count(summary?.active)} />
            <Readout label="Prospects" value={count(summary?.prospects)} />
            <Readout label="Ended" value={count(summary?.ended)} hint="Lapsed or terminated" />
            <Readout label="Open-ended" value={count(summary?.openEnded)} hint="Active with no end date" />
          </div>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Readout label="Partnerships on record" value={count(summary?.total)} />
            <Readout
              label="Partnership value"
              value={money(summary?.totalValue, config.currencySymbol)}
              hint="Cash and in-kind combined"
            />
            <Readout
              label="Contributing nothing"
              value={count(summary?.inactiveActive?.length)}
              hint="Active but recorded no value"
            />
          </div>
</>}
/>

{sectionControls}

{summary && summary.expired.length > 0 && (
            <div className="rounded-xl bg-amber-50 px-3 py-2">
              <p className="text-xs font-semibold text-amber-800">Marked active, but the agreement has ended</p>
              <ul className="mt-1 list-inside list-disc text-[11px] text-amber-700">
                {summary.expired.map((e) => (
                  <li key={e.partner}>
                    {e.partner}: ended {e.endDate}
                  </li>
                ))}
              </ul>
            </div>
          )}

<Fieldset
            title="Partnership register"
            description="One compact row per partner relationship. Lapsed partnerships stay in the register rather than being deleted, because one that ended is a fact worth reporting. A partnership running since January belongs in this month, not in January."
          >
            <RegisterFilterBar
              filter={filter.filter}
              setFilter={filter.setFilter}
              onClear={filter.clear}
              showing={filter.filtered.length}
              total={data.records.length}
              statuses={config.partnershipStatuses}
              searchLabel="Search partner or contact"
            />
            <RegisterControls
              blocked={Boolean(edit)}
              message={editor.blockedMessage}
              addLabel="Add partnership"
              onAdd={() => {
                const row = { ...blankPartnershipRecord(), id: uid() };
                // Newest first, beside the button. Clearing filters keeps the blank record visible.
                filter.clear();
                change({ records: [row, ...data.records] });
                editor.startEdit(row, true);
              }}
            />
            <div className="flex flex-col gap-2">
              {filter.filtered.length === 0 ? (
                <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
                  No partnerships recorded yet. Adjust the filters or add a partnership.
                </p>
              ) : (
                filter.filtered.map((row, index) => {
                  const isEditing = edit?.id === row.id;
                  const source = isEditing ? edit.draft : row;
                  return (
                    <RecordBlock<PartnershipRecord>
                      key={row.id}
                      row={source}
                      index={index}
                      highlight={editor.highlightId === row.id}
                      summaryColumns={summaryColumns}
                      status={row.status}
                      expanded={editor.expanded.includes(row.id) || isEditing}
                      editing={isEditing}
                      errors={isEditing ? editor.errors : []}
                      onToggle={() => editor.toggle(row.id)}
                      onEdit={() => (isEditing ? editor.discardEdit() : editor.startEdit(row))}
                      onSave={editor.saveEdit}
                      onCancel={editor.discardEdit}
                      createdAt={row.createdAt}
                      editFields={
                        <>
                          <TextField label="Partner" value={source.partner} required onChange={(v) => patchDraft({ partner: v })} />
                          <SelectField label="Type" value={source.type} options={config.partnershipTypes} required onChange={(v) => patchDraft({ type: v } as never)} />
                          <SelectField label="Status" value={source.status} options={config.partnershipStatuses} required onChange={(v) => patchDraft({ status: v } as never)} />
                          <TextField label="Start date" type="date" value={source.startDate} required onChange={(v) => patchDraft({ startDate: v })} />
                          <TextField label="End date" type="date" value={source.endDate} onChange={(v) => patchDraft({ endDate: v })} />
                          <SelectField label="Contribution" value={source.contribution} options={config.partnershipContributions} onChange={(v) => patchDraft({ contribution: v } as never)} />
                          <NumberField label="Value" value={source.value} suffix={config.currencySymbol} onChange={(v) => patchDraft({ value: v })} />
                          <TextField label="Contact person" value={source.contactPerson} onChange={(v) => patchDraft({ contactPerson: v })} />
                          <TextArea label="Notes" value={source.notes} rows={1} onChange={(v) => patchDraft({ notes: v })} />
                        </>
                      }
                      readOnly={
                        <>
                          <ReadOnlyField label="Type" value={row.type || "-"} />
                          <ReadOnlyField label="Status" value={<StatusChip status={row.status} compact />} />
                          <ReadOnlyField label="Start date" value={row.startDate || "-"} />
                          <ReadOnlyField label="End date" value={row.endDate || "-"} />
                          <ReadOnlyField label="Contribution" value={row.contribution || "-"} />
                          <ReadOnlyField label="Value" value={panelValue(money(row.value, config.currencySymbol)).text} />
                          <ReadOnlyField label="Contact person" value={row.contactPerson || "-"} />
                          <ReadOnlyField label="Notes" value={row.notes || "-"} />
                        </>
                      }
                      actions={
                        <ConfirmRemoveButton
                          label="Remove"
                          name={`partnership "${row.partner || "untitled"}"`}
                          onConfirm={() => change({ records: data.records.filter((r) => r.id !== row.id) })}
                        />
                      }
                    />
                  );
                })
              )}
            </div>
          </Fieldset>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section 5 - Website activity
// ---------------------------------------------------------------------------

export function WebsiteSection({
  report,
  data,
  onChange,
  onImport,
  kpis,
  config,
}: {
  report: MarketingReport;
  data: MarketingWebsiteData;
  onChange: (data: MarketingWebsiteData) => void;
  /** Commits imported rows together with the "CSV import" source. */
  onImport?: (data: MarketingWebsiteData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
}) {
  const change = useSectionChange(data, onChange);
  const summary = summariseWebsite(report);
  const [importOpen, setImportOpen] = useState(false);
  const spec = websiteCsvSpec();

  const sectionControls = (
<>
<MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
<DataSourceHint />
<NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => change({ notApplicable })}
        what="Website activity reporting"
      />
</>
);

  return (
    <div className="flex flex-col gap-5">
      

      {data.notApplicable ? (<>
{sectionControls}
<NoDataNote
          what="Website activity"
          reason="Marked Not Applicable. No website KPI will be derived and submission is not blocked."
        />
</>) : (
        <>
          <SectionPanel
  summary={<Commentary storageKey="Website summary"
            value={data.commentary}
            onChange={(v) => change({ commentary: v })}
            hint="What the traffic did, and whether the numbers reconcile"
          />}
  previewStatus={previewMarketingStatus}
  items={[
              {
                kpi: kpis.find((k) => k.id === "kpi-website-sessions"),
                value: summary?.sessions ?? null,
                emptyNote: "No sessions recorded.",
                label: "Website Sessions",
              },
              {
                kpi: kpis.find((k) => k.id === "kpi-website-enquiry-rate"),
                value: summary?.enquiryRatePct ?? null,
                emptyNote: "No sessions recorded, so there is no rate.",
                label: "Website Enquiry Rate",
              },
            ]}
  preview={(items) => <MarketingWarningPreview
            config={config}
            items={items}
          />}
  figures={<>
      <ReadoutStrip
        chips={[
          { label: "Sessions", value: count(summary?.sessions) },
          { label: "Unique visitors", value: count(summary?.uniqueVisitors) },
          { label: "Enquiries from site", value: count(summary?.enquiriesFromSite) },
          { label: "Site enquiry rate", value: pct(summary?.enquiryRatePct) },
        ]}
        details={
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            <Readout label="Returning visitor share" value={pct(summary?.returningSharePct)} />
            <Readout
              label="Site vs enquiry register"
              value={
                !summary
                  ? "-"
                  : summary.unmatchedSiteEnquiries
                    ? `${summary.unmatchedSiteEnquiries} missing`
                    : "Reconciles"
              }
              hint="Site-raised enquiries the enquiry register does not hold"
            />
          </div>
        }
      />
  </>}
/>

{sectionControls}

{summary && (summary.unmatchedSiteEnquiries ?? 0) > 0 && (
            <NoDataNote
              what="Website enquiry rate"
              reason={`Analytics records ${summary.enquiriesFromSite ?? 0} site-raised enquiries but the enquiry register holds ${(summary.enquiriesFromSite ?? 0) - (summary.unmatchedSiteEnquiries ?? 0)}. Add the missing enquiries, or correct the analytics figure, before the rate is reported.`}
            />
          )}

<Fieldset
            title="Website register (imported from analytics)"
            description="One read-only row per analytics period. The site enquiry figure is checked against the enquiry register, because the two describe the same month and if they disagree neither can be reported yet."
          >
            <div className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-white/60 px-4 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-butter hover:bg-ink-soft"
                >
                  Import CSV
                </button>
                <p className="text-[11px] leading-snug text-ink-soft/50">
                  Expected columns: Period, Start date, End date, Sessions, Unique visitors, Enquiries from site,
                  Conversions, Top landing page, Notes.
                </p>
              </div>
              {report.dataSource.failedAt && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  Last import failed on {new Date(report.dataSource.failedAt).toLocaleString("en-ZA")}:{" "}
                  {report.dataSource.failureReason ?? "No reason recorded."}
                </p>
              )}
            </div>

            <Modal
              open={importOpen}
              onClose={() => setImportOpen(false)}
              title="Website Activity - CSV import"
              subtitle="Map the columns, check the preview, then choose replace or append."
              size="lg"
            >
              <CsvImportWizard
                spec={spec}
                existingCount={data.records.length}
                existing={data.records}
                onCancel={() => setImportOpen(false)}
                onCommit={(imported, mode) => {
                  (onImport ?? onChange)({
                    ...data,
                    records: mode === "replace" ? imported : [...data.records, ...imported],
                  });
                  setImportOpen(false);
                }}
              />
            </Modal>

            {data.records.length === 0 ? (
              <p className="rounded-xl bg-ink/[0.03] px-4 py-4 text-xs text-ink-soft/50">
                No website activity imported yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-ink/10">
                <FilteredTable rows={data.records} searchLabel="Search website periods" textOf={(row) => `${row.period} ${row.topLandingPage}`} dateOf={(row) => row.startDate}>
{(visible) => (
<table className="w-full min-w-[720px] text-left">
                  <thead className="bg-ink/[0.03] text-[10px] uppercase tracking-wide text-ink-soft/50">
                    <tr>
                      <th className="px-4 py-3">Period</th>
                      <th className="px-4 py-3">Sessions</th>
                      <th className="px-4 py-3">Unique visitors</th>
                      <th className="px-4 py-3">Enquiries from site</th>
                      <th className="px-4 py-3">Conversions</th>
                      <th className="px-4 py-3">Top landing page</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => (
                      <tr key={row.id} className="border-t border-ink/5 text-xs text-ink-soft/75">
                        <td className="px-4 py-3 font-semibold text-ink">{row.period || "-"}</td>
                        <td className="px-4 py-3">{panelValue(count(row.sessions)).text}</td>
                        <td className="px-4 py-3">{panelValue(count(row.uniqueVisitors)).text}</td>
                        <td className="px-4 py-3">{panelValue(count(row.enquiriesFromSite)).text}</td>
                        <td className="px-4 py-3">{panelValue(count(row.conversions)).text}</td>
                        <td className="px-4 py-3">{row.topLandingPage || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
)}
</FilteredTable>
              </div>
            )}
          </Fieldset>
        </>
      )}
    </div>
  );
}
