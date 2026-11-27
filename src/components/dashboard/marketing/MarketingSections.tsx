import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import {
  Checkbox,
  Fieldset,
  NumberField,
  Readout,
  RecordTable,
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
  WebsiteActivityRecord,
} from "../../../types/marketing";
import {
  blankCampaignRecord,
  blankEnquiryRecord,
  blankLeadSourceRecord,
  blankPartnershipRecord,
  blankWebsiteActivityRecord,
} from "../../../data/marketingSeed";
import {
  previewMarketingStatus,
  responseTimeDays,
  summariseCampaigns,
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
import { useRegisterEditor, type RecordEditState, type RegisterEditHandle } from "../useRegisterEditor";
import { validateMarketingReport } from "../../../data/marketingValidation";
import { RegisterCsvBar } from "../../common/RegisterCsvBar";
import {
  campaignCsvSpec,
  enquiryCsvSpec,
  leadGenerationCsvSpec,
  partnershipCsvSpec,
  websiteCsvSpec,
} from "../../../data/marketingCsv";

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
  value,
  onChange,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  hint: string;
}) {
  return (
    <TextArea
      label="Section commentary"
      value={value}
      onChange={onChange}
      hint={hint}
      rows={2}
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

/** Expand all / Collapse all / + Add, with the one-open-record rule stated in
 *  words next to the disabled button rather than only implied by it. */
function RegisterControls({
  onExpandAll,
  onCollapseAll,
  onAdd,
  addLabel,
  blocked,
}: {
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onAdd: () => void;
  addLabel: string;
  blocked: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onExpandAll}
        className="rounded-full border border-ink/10 px-3 py-1 text-[11px] font-semibold text-ink-soft/60 hover:bg-ink/5"
      >
        Expand all
      </button>
      <button
        type="button"
        onClick={onCollapseAll}
        className="rounded-full border border-ink/10 px-3 py-1 text-[11px] font-semibold text-ink-soft/60 hover:bg-ink/5"
      >
        Collapse all
      </button>
      <button
        type="button"
        disabled={blocked}
        onClick={onAdd}
        className="rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5 disabled:opacity-40"
      >
        + {addLabel}
      </button>
      {blocked && <span className="text-[11px] text-ink-soft/50">Save or cancel the open record first</span>}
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
}: {
  report: MarketingReport;
  data: MarketingEnquiryData;
  onChange: (data: MarketingEnquiryData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
  actor: string;
}) {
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

  const responseTimes = data.records
    .map((r) => responseTimeDays(r))
    .filter((v): v is number => v !== null);
  const averageResponse =
    responseTimes.length > 0
      ? Math.round((responseTimes.reduce((sum, v) => sum + v, 0) / responseTimes.length) * 10) / 10
      : null;

  const enqKpi = kpis.find((k) => k.id === "kpi-enquiries");
  const convKpi = kpis.find((k) => k.id === "kpi-conversion");

  return (
    <div className="flex flex-col gap-4">
      <MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
      <DataSourceHint />
      <NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Enquiry reporting"
      />

      {data.notApplicable ? (
        <NoDataNote
          what="Enquiries"
          reason="Marked Not Applicable. No enquiry KPI will be derived and submission is not blocked."
        />
      ) : (
        <>
          <Fieldset
            title="Enquiry register (typed)"
            description="One row per person who asked about a programme. The outcome is what makes the conversion rate derivable, so an open enquiry stays blank rather than being guessed at."
            aside={
              <RegisterCsvBar
                spec={enquiryCsvSpec(config)}
                records={data.records}
                onImport={(records, mode) =>
                  onChange({ ...data, records: mode === "replace" ? records : [...data.records, ...records] })
                }
              />
            }
          >
            <RecordTable<EnquiryRecord>
              rows={data.records}
              onUpdate={update}
              onRemove={(id) => onChange({ ...data, records: data.records.filter((r) => r.id !== id) })}
              onAdd={() => onChange({ ...data, records: [...data.records, { ...blankEnquiryRecord(), id: uid() }] })}
              addLabel="Add enquiry"
              emptyText="No enquiries recorded yet."
              columns={[
                {
                  key: "firstName",
                  label: "First name",
                  render: (row, patch) => (
                    <TextField label="First name" value={row.firstName ?? ""} onChange={(v) => patch({ firstName: v } as never)} />
                  ),
                },
                {
                  key: "surname",
                  label: "Surname",
                  render: (row, patch) => (
                    <TextField label="Surname" value={row.surname ?? ""} onChange={(v) => patch({ surname: v } as never)} />
                  ),
                },
                {
                  key: "cell",
                  label: "Cell number",
                  render: (row, patch) => (
                    <TextField label="Cell number" value={row.cell ?? ""} onChange={(v) => patch({ cell: v } as never)} />
                  ),
                },
                {
                  key: "email",
                  label: "Email",
                  render: (row, patch) => (
                    <TextField label="Email" value={row.email ?? ""} onChange={(v) => patch({ email: v } as never)} />
                  ),
                },
                {
                  key: "channel",
                  label: "Channel",
                  required: true,
                  render: (row, patch) => (
                    <SelectField
                      label="Channel"
                      value={row.channel}
                      options={config.enquiryChannels}
                      required
                      onChange={(v) => patch({ channel: v } as never)}
                    />
                  ),
                },
                {
                  key: "dateReceived",
                  label: "Date received",
                  required: true,
                  render: (row, patch) => (
                    <TextField
                      label="Date received"
                      type="date"
                      value={row.dateReceived}
                      required
                      onChange={(v) => patch({ dateReceived: v } as never)}
                    />
                  ),
                },
                {
                  key: "programmeInterest",
                  label: "Programme",
                  required: true,
                  render: (row, patch) => (
                    <SelectField
                      label="Programme of interest"
                      value={row.programmeInterest}
                      options={config.programmes}
                      required
                      onChange={(v) => patch({ programmeInterest: v } as never)}
                    />
                  ),
                },
                {
                  key: "courseOfInterest",
                  label: "Course of interest",
                  render: (row, patch) => (
                    <SelectField
                      label="Course of interest"
                      value={row.courseOfInterest ?? ""}
                      options={config.courses}
                      blankLabel={config.courses.length === 0 ? "No courses added yet" : "Not set"}
                      blankDisabled={config.courses.length === 0}
                      onChange={(v) => patch({ courseOfInterest: v } as never)}
                      hint="Courses are added in Administration."
                    />
                  ),
                },
                {
                  key: "province",
                  label: "Province",
                  render: (row, patch) => (
                    <SelectField
                      label="Province"
                      value={row.province}
                      options={config.provinces}
                      onChange={(v) => patch({ province: v } as never)}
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
                      options={config.enquiryStatuses}
                      required
                      onChange={(v) => patch({ status: v } as never)}
                    />
                  ),
                },
                {
                  key: "statusChanges",
                  label: "Status history",
                  render: (row) => (
                    <div className="flex flex-col gap-1 rounded-xl bg-ink/[0.03] px-2 py-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">
                        Status history
                      </span>
                      {(row.statusChanges ?? []).length === 0 ? (
                        <span className="text-[11px] text-ink-soft/50">No changes recorded.</span>
                      ) : (
                        (row.statusChanges ?? []).map((change, i) => (
                          <span key={i} className="text-[11px] text-ink-soft/70">
                            {change.from || "Not set"} → {change.to} · {change.by} ·{" "}
                            {new Date(change.at).toLocaleDateString("en-ZA")}
                          </span>
                        ))
                      )}
                      <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
                    </div>
                  ),
                },
                {
                  key: "outcome",
                  label: "Outcome",
                  render: (row, patch) => (
                    <SelectField
                      label="Outcome"
                      value={row.outcome}
                      options={config.enquiryOutcomes}
                      onChange={(v) => patch({ outcome: v } as never)}
                      hint="Leave blank while the enquiry is still open."
                    />
                  ),
                },
                {
                  key: "outcomeDate",
                  label: "Outcome date",
                  render: (row, patch) => (
                    <TextField label="Outcome date" type="date" value={row.outcomeDate} onChange={(v) => patch({ outcomeDate: v } as never)} />
                  ),
                },
                {
                  key: "contactVerified",
                  label: "Contact verified",
                  render: (row, patch) => (
                    <Checkbox
                      label="Contact details verified"
                      checked={row.contactVerified}
                      onChange={(v) => patch({ contactVerified: v } as never)}
                      hint="An unverified contact is excluded from the reportable conversion rate."
                    />
                  ),
                },
                {
                  key: "handledBy",
                  label: "Handled by",
                  render: (row, patch) => (
                    <TextField label="Handled by" value={row.handledBy} onChange={(v) => patch({ handledBy: v } as never)} />
                  ),
                },
                {
                  key: "notes",
                  label: "Notes",
                  render: (row, patch) => (
                    <TextArea
                      label="Notes"
                      value={row.notes}
                      onChange={(v) => patch({ notes: v } as never)}
                      rows={1}
                      placeholder="Name the campaign here if the enquiry came from one"
                    />
                  ),
                },
              ]}
            />
          </Fieldset>

          <ReadoutStrip
            chips={[
              { label: "Enquiries recorded", value: count(summary?.total) },
              { label: "Converted", value: count(summary?.converted) },
              {
                label: "Conversion rate",
                value: summary?.conversionRatePct === null || summary?.conversionRatePct === undefined ? "-" : pct(summary.conversionRatePct),
                hint: summary?.conversionRatePct === null || summary?.conversionRatePct === undefined ? "Not derivable yet" : undefined,
              },
              { label: "Still deciding", value: count(summary?.open), hint: "Not a failure, just unresolved" },
            ]}
          />

          <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Readout label="Enquiries recorded" value={count(summary?.total)} />
                  <Readout label="Excluding duplicates" value={count(summary?.totalExcludingDuplicates)} />
                  <Readout label="Converted" value={count(summary?.converted)} />
                  <Readout label="Still deciding" value={count(summary?.open)} hint="Not a failure, just unresolved" />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Readout
                    label="Conversion rate"
                    value={pct(summary?.conversionRatePct)}
                    hint="Converted of all enquiries, excluding duplicates"
                  />
                  <Readout
                    label="Reportable rate"
                    value={pct(summary?.reportableConversionRatePct)}
                    hint="Excludes unverified contacts entirely"
                  />
                  <Readout label="Unverifiable contacts" value={count(summary?.unverifiable)} />
                  <Readout label="Duplicates excluded" value={count(summary?.duplicates)} />
                </div>

                {summary && summary.outcomesRecorded === 0 && (
                  <NoDataNote
                    what="Conversion rate"
                    reason={`No outcome has been recorded for any of the ${summary.totalExcludingDuplicates} enquiries. Reporting 0% would say every enquiry failed, which is not what is known, so the KPI will be left uncalculated.`}
                  />
                )}

                <MarketingWarningPreview
                  config={config}
                  items={[
                    {
                      kpi: enqKpi,
                      value: summary?.total ?? null,
                      emptyNote: "No enquiries recorded.",
                      label: "Student (Training) Enquiries",
                    },
                    {
                      kpi: convKpi,
                      value: summary?.reportableConversionRatePct ?? null,
                      emptyNote: "No outcomes recorded, so no rate to calculate.",
                      label: "Enquiry to Enrolment Conversion",
                    },
                  ]}
                />
          </>

          <Commentary
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            hint="What changed this month, and why"
          />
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
}: {
  report: MarketingReport;
  data: MarketingCampaignData;
  onChange: (data: MarketingCampaignData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
}) {
  const summary = summariseCampaigns(report);
  const update = (id: string, patch: Partial<CampaignRecord>) =>
    onChange({ ...data, records: data.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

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

  return (
    <div className="flex flex-col gap-4">
      <MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
      <DataSourceHint />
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
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Readout label="Campaigns" value={String(data.records.length)} />
              <Readout label="Completed" value={count(summary?.completed)} />
              <Readout label="Total spend" value={money(summary?.totalSpend, config.currencySymbol)} />
            </div>
          </div>
        }
      />
      <NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Campaign reporting"
      />

      {data.notApplicable ? (
        <NoDataNote
          what="Campaigns"
          reason="Marked Not Applicable. No campaign KPI will be derived and submission is not blocked."
        />
      ) : (
        <>
          <Fieldset
            title="Campaign register (typed)"
            description="One row per campaign. Spend is recorded here and the enquiries it produced are recorded on the enquiry register with the campaign named, which is what makes cost per enquiry derivable instead of typed."
            aside={
              <RegisterCsvBar
                spec={campaignCsvSpec(config)}
                records={data.records}
                onImport={(records, mode) =>
                  onChange({ ...data, records: mode === "replace" ? records : [...data.records, ...records] })
                }
              />
            }
          >
            <RecordTable<CampaignRecord>
              rows={data.records}
              onUpdate={update}
              onRemove={(id) => onChange({ ...data, records: data.records.filter((r) => r.id !== id) })}
              onAdd={() => onChange({ ...data, records: [...data.records, { ...blankCampaignRecord(), id: uid() }] })}
              addLabel="Add campaign"
              emptyText="No campaigns recorded yet."
              columns={[
                {
                  key: "name",
                  label: "Name",
                  required: true,
                  render: (row, patch) => (
                    <TextField
                      label="Campaign name"
                      value={row.name}
                      required
                      onChange={(v) => patch({ name: v } as never)}
                      hint="Referenced by the enquiry register."
                    />
                  ),
                },
                {
                  key: "channel",
                  label: "Channel",
                  required: true,
                  render: (row, patch) => (
                    <SelectField
                      label="Channel"
                      value={row.channel}
                      options={config.campaignChannels}
                      required
                      onChange={(v) => patch({ channel: v } as never)}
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
                      options={config.campaignStatuses}
                      required
                      onChange={(v) => patch({ status: v } as never)}
                    />
                  ),
                },
                {
                  key: "startDate",
                  label: "Start date",
                  required: true,
                  render: (row, patch) => (
                    <TextField
                      label="Start date"
                      type="date"
                      value={row.startDate}
                      required
                      onChange={(v) => patch({ startDate: v } as never)}
                    />
                  ),
                },
                {
                  key: "endDate",
                  label: "End date",
                  render: (row, patch) => (
                    <TextField
                      label="End date"
                      type="date"
                      value={row.endDate}
                      onChange={(v) => patch({ endDate: v } as never)}
                      hint="Required once the campaign has completed."
                    />
                  ),
                },
                {
                  key: "budget",
                  label: "Budget",
                  render: (row, patch) => (
                    <NumberField
                      label="Budget"
                      value={row.budget}
                      onChange={(v) => patch({ budget: v } as never)}
                      suffix={config.currencySymbol}
                    />
                  ),
                },
                {
                  key: "spend",
                  label: "Spend",
                  render: (row, patch) => (
                    <NumberField
                      label="Spend"
                      value={row.spend}
                      onChange={(v) => patch({ spend: v } as never)}
                      suffix={config.currencySymbol}
                      hint="Actual, not committed."
                    />
                  ),
                },
                {
                  key: "reach",
                  label: "Reach",
                  render: (row, patch) => (
                    <NumberField label="Reach" value={row.reach} onChange={(v) => patch({ reach: v } as never)} />
                  ),
                },
                {
                  key: "reachTarget",
                  label: "Reach target",
                  render: (row, patch) => (
                    <NumberField label="Reach target" value={row.reachTarget ?? null} onChange={(v) => patch({ reachTarget: v } as never)} />
                  ),
                },
                {
                  key: "impressions",
                  label: "Impressions",
                  render: (row, patch) => (
                    <NumberField label="Impressions" value={row.impressions ?? null} onChange={(v) => patch({ impressions: v } as never)} />
                  ),
                },
                {
                  key: "clicks",
                  label: "Clicks",
                  render: (row, patch) => (
                    <NumberField label="Clicks" value={row.clicks ?? null} onChange={(v) => patch({ clicks: v } as never)} />
                  ),
                },
                {
                  key: "videoViews",
                  label: "Video views",
                  render: (row, patch) => (
                    <NumberField label="Video views" value={row.videoViews ?? null} onChange={(v) => patch({ videoViews: v } as never)} />
                  ),
                },
                {
                  key: "followersGained",
                  label: "Followers gained",
                  render: (row, patch) => (
                    <NumberField label="Followers gained" value={row.followersGained ?? null} onChange={(v) => patch({ followersGained: v } as never)} />
                  ),
                },
                {
                  key: "likes",
                  label: "Likes (total)",
                  render: (row, patch) => (
                    <NumberField label="Likes (total)" value={row.likes ?? null} onChange={(v) => patch({ likes: v } as never)} />
                  ),
                },
                {
                  key: "comments",
                  label: "Comments (total)",
                  render: (row, patch) => (
                    <NumberField label="Comments (total)" value={row.comments ?? null} onChange={(v) => patch({ comments: v } as never)} />
                  ),
                },
                {
                  key: "shares",
                  label: "Retweets / shares (total)",
                  render: (row, patch) => (
                    <NumberField label="Retweets / shares (total)" value={row.shares ?? null} onChange={(v) => patch({ shares: v } as never)} />
                  ),
                },
                {
                  key: "progress",
                  label: "Reach, spend and time",
                  wide: true,
                  render: (row) => {
                    const start = row.startDate ? new Date(row.startDate).getTime() : NaN;
                    const end = row.endDate ? new Date(row.endDate).getTime() : NaN;
                    const elapsed = Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.min(1, Math.max(0, (today - start) / (end - start))) : null;
                    return (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {row.reachTarget !== null && row.reachTarget !== undefined ? (
                          <ProgressBar label="Reach vs target" value={row.reach ?? 0} target={row.reachTarget} />
                        ) : (
                          <div className="flex flex-col gap-1 rounded-xl border border-dashed border-butter-dark/60 bg-butter/10 px-2 py-1.5">
                            <span className="text-[11px] font-semibold text-ink">Set a reach target</span>
                            <button
                              type="button"
                              onClick={focusReachTarget}
                              className="self-start rounded-full border border-ink/15 px-2 py-0.5 text-[10px] font-semibold text-ink hover:bg-white"
                            >
                              Go to Reach target
                            </button>
                          </div>
                        )}
                        {row.budget !== null && row.spend !== null ? (
                          <ProgressBar label="Spend vs budget" value={row.spend} target={row.budget} />
                        ) : (
                          <span className="self-center text-[11px] text-ink-soft/50">
                            Spend and budget are needed for a spend bar.
                          </span>
                        )}
                        {elapsed !== null ? (
                          <ProgressBar label="Time elapsed" value={Math.round(elapsed * 100)} target={100} />
                        ) : (
                          <span className="self-center text-[11px] text-ink-soft/50">
                            Start and end dates are needed for a time bar.
                          </span>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          </Fieldset>

          <Fieldset title="Campaign mix" description="Counted from the campaign register. No figure here is typed.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

          <Commentary
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            hint="What the campaigns were for and whether they worked"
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

          <MarketingWarningPreview
            config={config}
            items={[
              {
                kpi: kpis.find((k) => k.id === "kpi-campaigns-delivered"),
                value: summary?.completed ?? null,
                emptyNote: "No completed campaigns.",
                label: "Campaigns Delivered",
              },
            ]}
          />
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
  const summary = summariseLeads(report);
  const update = (id: string, patch: Partial<LeadSourceRecord>) =>
    onChange({ ...data, records: data.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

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
    dropRow: (id) => onChange({ ...data, records: data.records.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  const summaryColumns: SummaryColumn<LeadSourceRecord>[] = [
    { key: "source", label: "Source", render: (row) => row.source || "-" },
    { key: "period", label: "Period", render: (row) => row.period || "-" },
    { key: "generated", label: "Generated", render: (row) => count(row.leadsGenerated) },
    { key: "qualified", label: "Qualified", render: (row) => count(row.leadsQualified) },
    { key: "converted", label: "Converted", render: (row) => count(row.leadsConverted) },
    { key: "spend", label: "Spend", render: (row) => money(row.spend, config.currencySymbol) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
      <DataSourceHint />
      <ReadoutStrip
        chips={[
          { label: "Leads generated", value: count(summary?.generated) },
          { label: "Qualified", value: count(summary?.qualified) },
          { label: "Converted", value: count(summary?.converted) },
          { label: "Conversion rate", value: pct(summary?.conversionRatePct) },
        ]}
        details={
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Readout label="Leads generated" value={count(summary?.generated)} />
            <Readout label="Qualified" value={count(summary?.qualified)} />
            <Readout label="Converted" value={count(summary?.converted)} />
            <Readout label="Spend" value={money(summary?.totalSpend, config.currencySymbol)} />
          </div>
        }
      />
      <NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Lead generation reporting"
      />

      {data.notApplicable ? (
        <NoDataNote
          what="Lead generation"
          reason="Marked Not Applicable. No lead KPI will be derived and submission is not blocked."
        />
      ) : (
        <>
          <Fieldset
            title="Lead register"
            description="One compact row per source per period, with the three counts that make a funnel: generated, qualified, converted. The rates are calculated from these, and the ordering is checked, because a funnel where more leads convert than were generated is a typing mistake rather than a result."
            aside={
              <RegisterCsvBar
                spec={leadGenerationCsvSpec(config)}
                records={data.records}
                onImport={(records, mode) =>
                  onChange({ ...data, records: mode === "replace" ? records : [...data.records, ...records] })
                }
              />
            }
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
              onExpandAll={() => editor.expandAll(filter.filtered.map((r) => r.id))}
              onCollapseAll={editor.collapseAll}
              blocked={Boolean(edit)}
              addLabel="Add lead source"
              onAdd={() => {
                const row = { ...blankLeadSourceRecord(), id: uid() };
                onChange({ ...data, records: [...data.records, row] });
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
                          <ReadOnlyField label="Leads generated" value={count(row.leadsGenerated)} />
                          <ReadOnlyField label="Leads qualified" value={count(row.leadsQualified)} />
                          <ReadOnlyField label="Leads converted" value={count(row.leadsConverted)} />
                          <ReadOnlyField label="Spend" value={money(row.spend, config.currencySymbol)} />
                          <ReadOnlyField label="Notes" value={row.notes || "-"} />
                        </>
                      }
                    />
                  );
                })
              )}
            </div>
          </Fieldset>

          <Commentary
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            hint="Which sources worked and which wasted money"
          />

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

          <MarketingWarningPreview
            config={config}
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
          />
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
  const summary = summarisePartnerships(report, today);
  const update = (id: string, patch: Partial<PartnershipRecord>) =>
    onChange({ ...data, records: data.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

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
    dropRow: (id) => onChange({ ...data, records: data.records.filter((r) => r.id !== id) }),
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
    { key: "value", label: "Value", render: (row) => money(row.value, config.currencySymbol) },
    { key: "contribution", label: "Contribution", render: (row) => row.contribution || "-" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
      <DataSourceHint />
      <ReadoutStrip
        chips={[
          { label: "Active", value: count(summary?.active), tone: "good" },
          { label: "Prospects", value: count(summary?.prospects) },
          { label: "Ended", value: count(summary?.ended) },
          { label: "Partnership value", value: money(summary?.totalValue, config.currencySymbol) },
        ]}
        details={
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
        }
      />
      <NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Partnership reporting"
      />

      {data.notApplicable ? (
        <NoDataNote
          what="Partnerships"
          reason="Marked Not Applicable. No partnership KPI will be derived and submission is not blocked."
        />
      ) : (
        <>
          <Fieldset
            title="Partnership register"
            description="One compact row per partner relationship. Lapsed partnerships stay in the register rather than being deleted, because one that ended is a fact worth reporting. A partnership running since January belongs in this month, not in January."
            aside={
              <RegisterCsvBar
                spec={partnershipCsvSpec(config)}
                records={data.records}
                onImport={(records, mode) =>
                  onChange({ ...data, records: mode === "replace" ? records : [...data.records, ...records] })
                }
              />
            }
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
              onExpandAll={() => editor.expandAll(filter.filtered.map((r) => r.id))}
              onCollapseAll={editor.collapseAll}
              blocked={Boolean(edit)}
              addLabel="Add partnership"
              onAdd={() => {
                const row = { ...blankPartnershipRecord(), id: uid() };
                onChange({ ...data, records: [...data.records, row] });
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
                          <ReadOnlyField label="Value" value={money(row.value, config.currencySymbol)} />
                          <ReadOnlyField label="Contact person" value={row.contactPerson || "-"} />
                          <ReadOnlyField label="Notes" value={row.notes || "-"} />
                        </>
                      }
                    />
                  );
                })
              )}
            </div>
          </Fieldset>

          <Commentary
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            hint="What each partner actually did this month"
          />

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

          <MarketingWarningPreview
            config={config}
            items={[
              {
                kpi: kpis.find((k) => k.id === "kpi-active-partnerships"),
                value: summary?.active ?? null,
                emptyNote: "No active partnerships.",
                label: "Active Partnerships",
              },
            ]}
          />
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
  kpis,
  config,
  edit,
  setEdit,
  editRef,
}: {
  report: MarketingReport;
  data: MarketingWebsiteData;
  onChange: (data: MarketingWebsiteData) => void;
  kpis: Kpi[];
  config: MarketingConfig;
} & MarketingRegisterEditProps<WebsiteActivityRecord>) {
  const summary = summariseWebsite(report);
  const update = (id: string, patch: Partial<WebsiteActivityRecord>) =>
    onChange({ ...data, records: data.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const filter = useRegisterFilter(data.records, {
    searchKeys: ["period", "topLandingPage", "notes"],
    dateKey: "startDate",
  });

  const editor = useRegisterEditor<WebsiteActivityRecord>({
    edit,
    setEdit,
    editRef,
    validate: (draft) => draftIssues(report, data, data.records, draft, "website", config),
    commit: (id, draft) => update(id, draft),
    dropRow: (id) => onChange({ ...data, records: data.records.filter((r) => r.id !== id) }),
  });
  const { patchDraft } = editor;

  const summaryColumns: SummaryColumn<WebsiteActivityRecord>[] = [
    { key: "period", label: "Period", render: (row) => row.period || "-" },
    { key: "sessions", label: "Sessions", render: (row) => count(row.sessions) },
    { key: "uniqueVisitors", label: "Unique visitors", render: (row) => count(row.uniqueVisitors) },
    { key: "enquiries", label: "Enquiries from site", render: (row) => count(row.enquiriesFromSite) },
    { key: "conversions", label: "Conversions", render: (row) => count(row.conversions) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <MarketingSourceTag source={report.dataSource} reportingPeriod={report.reportingPeriod} />
      <DataSourceHint />
      <ReadoutStrip
        chips={[
          { label: "Sessions", value: count(summary?.sessions) },
          { label: "Unique visitors", value: count(summary?.uniqueVisitors) },
          { label: "Enquiries from site", value: count(summary?.enquiriesFromSite) },
          { label: "Site enquiry rate", value: pct(summary?.enquiryRatePct) },
        ]}
        details={
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Readout
              label="Returning visitor share"
              value={pct(summary?.returningSharePct)}
            />
            <Readout
              label="Site vs enquiry register"
              value={
                !summary
                  ? "Not derivable yet"
                  : summary.unmatchedSiteEnquiries
                    ? `${summary.unmatchedSiteEnquiries} missing`
                    : "Reconciles"
              }
              hint="Site-raised enquiries the enquiry register does not hold"
            />
          </div>
        }
      />
      <NotApplicable
        checked={data.notApplicable}
        onChange={(notApplicable) => onChange({ ...data, notApplicable })}
        what="Website activity reporting"
      />

      <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
        <p className="text-sm font-semibold text-ink">Bring in your analytics export</p>
        <p className="mt-0.5 text-xs text-ink-soft/50">
          Export the report from your analytics tool as CSV and upload it here. A live connection can be added later.
        </p>
        {report.dataSource.failedAt && (
          <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
            Last import failed on {new Date(report.dataSource.failedAt).toLocaleString("en-ZA")}:{" "}
            {report.dataSource.failureReason ?? "No reason recorded."}
          </p>
        )}
      </div>

      {data.notApplicable ? (
        <NoDataNote
          what="Website activity"
          reason="Marked Not Applicable. No website KPI will be derived and submission is not blocked."
        />
      ) : (
        <>
          <Fieldset
            title="Website register (imported from analytics)"
            description="One compact row per analytics period. The site enquiry figure is checked against the enquiry register, because the two describe the same month and if they disagree neither can be reported yet."
            aside={
              <RegisterCsvBar
                spec={websiteCsvSpec()}
                records={data.records}
                onImport={(records, mode) =>
                  onChange({ ...data, records: mode === "replace" ? records : [...data.records, ...records] })
                }
              />
            }
          >
            <RegisterFilterBar
              filter={filter.filter}
              setFilter={filter.setFilter}
              onClear={filter.clear}
              showing={filter.filtered.length}
              total={data.records.length}
              searchLabel="Search period or landing page"
            />
            <RegisterControls
              onExpandAll={() => editor.expandAll(filter.filtered.map((r) => r.id))}
              onCollapseAll={editor.collapseAll}
              blocked={Boolean(edit)}
              addLabel="Add analytics period"
              onAdd={() => {
                const row = { ...blankWebsiteActivityRecord(), id: uid() };
                onChange({ ...data, records: [...data.records, row] });
                editor.startEdit(row, true);
              }}
            />
            <div className="flex flex-col gap-2">
              {filter.filtered.length === 0 ? (
                <p className="rounded-xl bg-ink/[0.03] px-3 py-3 text-xs text-ink-soft/50">
                  No website activity recorded yet. Adjust the filters, add a period, or import a CSV export.
                </p>
              ) : (
                filter.filtered.map((row, index) => {
                  const isEditing = edit?.id === row.id;
                  const source = isEditing ? edit.draft : row;
                  return (
                    <RecordBlock<WebsiteActivityRecord>
                      key={row.id}
                      row={source}
                      index={index}
                      summaryColumns={summaryColumns}
                      badge={
                        <span className="hidden text-[10px] text-ink-soft/50 sm:inline">
                          {row.startDate} to {row.endDate}
                        </span>
                      }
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
                          <TextField label="Period" value={source.period} required onChange={(v) => patchDraft({ period: v })} placeholder="2026-09" />
                          <TextField label="Start date" type="date" value={source.startDate} required onChange={(v) => patchDraft({ startDate: v })} />
                          <TextField label="End date" type="date" value={source.endDate} required onChange={(v) => patchDraft({ endDate: v })} />
                          <NumberField label="Sessions" value={source.sessions} required onChange={(v) => patchDraft({ sessions: v })} />
                          <NumberField label="Unique visitors" value={source.uniqueVisitors} onChange={(v) => patchDraft({ uniqueVisitors: v })} />
                          <NumberField
                            label="Enquiries from site"
                            value={source.enquiriesFromSite}
                            onChange={(v) => patchDraft({ enquiriesFromSite: v })}
                          />
                          <NumberField label="Conversions" value={source.conversions} onChange={(v) => patchDraft({ conversions: v })} />
                          <TextField label="Top landing page" value={source.topLandingPage} onChange={(v) => patchDraft({ topLandingPage: v })} />
                          <TextArea label="Notes" value={source.notes} rows={1} onChange={(v) => patchDraft({ notes: v })} />
                        </>
                      }
                      readOnly={
                        <>
                          <ReadOnlyField label="Period" value={row.period || "-"} />
                          <ReadOnlyField label="Sessions" value={count(row.sessions)} />
                          <ReadOnlyField label="Unique visitors" value={count(row.uniqueVisitors)} />
                          <ReadOnlyField label="Enquiries from site" value={count(row.enquiriesFromSite)} />
                          <ReadOnlyField label="Conversions" value={count(row.conversions)} />
                          <ReadOnlyField label="Top landing page" value={row.topLandingPage || "-"} />
                          <ReadOnlyField label="Notes" value={row.notes || "-"} />
                        </>
                      }
                    />
                  );
                })
              )}
            </div>
          </Fieldset>

          <Commentary
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            hint="What the traffic did, and whether the numbers reconcile"
          />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Readout label="Sessions" value={count(summary?.sessions)} />
            <Readout label="Unique visitors" value={count(summary?.uniqueVisitors)} />
            <Readout label="Enquiries from site" value={count(summary?.enquiriesFromSite)} />
            <Readout label="Conversions" value={count(summary?.conversions)} />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Readout
              label="Site enquiry rate"
              value={pct(summary?.enquiryRatePct)}
              hint="Site enquiries of sessions"
            />
            <Readout label="Returning visitor share" value={pct(summary?.returningSharePct)} />
            <Readout
              label="Site vs enquiry register"
              value={
                !summary
                  ? "Not derivable yet"
                  : summary.unmatchedSiteEnquiries
                    ? `${summary.unmatchedSiteEnquiries} missing`
                    : "Reconciles"
              }
              hint="Site-raised enquiries the enquiry register does not hold"
            />
          </div>

          {summary && (summary.unmatchedSiteEnquiries ?? 0) > 0 && (
            <NoDataNote
              what="Website enquiry rate"
              reason={`Analytics records ${summary.enquiriesFromSite ?? 0} site-raised enquiries but the enquiry register holds ${(summary.enquiriesFromSite ?? 0) - (summary.unmatchedSiteEnquiries ?? 0)}. Add the missing enquiries, or correct the analytics figure, before the rate is reported.`}
            />
          )}

          <MarketingWarningPreview
            config={config}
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
          />
        </>
      )}
    </div>
  );
}
