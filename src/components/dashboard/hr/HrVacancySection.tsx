import { departmentDisplayName } from "../../../data/masterData";
import { SectionPanel } from "../SectionPanel";
import { previewStatus } from "../../../data/hrEngine";
import { useInSectionPanel } from "../panelContext";
import { PanelFigure } from "../PanelFigure";
import type { Kpi } from "../../../types";
import {
  DEPARTMENT_OPTIONS,
  HrFieldset,
  HrNumberField,
  HrSelectField,
  HrTextArea,
  HrTextField,
} from "./HrFields";
import { EditableRegister } from "../EditableRegister";
import { ReadOnlyField, type SummaryColumn } from "../RecordBlock";
import { formatTimestamp } from "../../../data/format";
import type { EmploymentType, HrVacancyData, Vacancy, VacancyPriority, VacancyStatus } from "../../../types/hr";
import { HR_KPI_IDS, summariseRecruitment } from "../../../data/hrEngine";
import { HrNotApplicableToggle, HrWarningPreview } from "./HrSectionChrome";

const STATUSES: readonly VacancyStatus[] = ["Open", "Shortlisting", "Interviewing", "Offer Out", "Filled", "Closed"];
const PRIORITIES: readonly VacancyPriority[] = ["Low", "Medium", "High", "Critical"];
const EMPLOYMENT_TYPES: readonly EmploymentType[] = ["Permanent", "Contract", "Part-time", "Intern", "Learner"];

function blankVacancy(): Vacancy {
  return {
    id: newId("vac"),
    createdAt: new Date().toISOString(),
    vacancyId: "",
    position: "",
    department: "Human Resources",
    location: "",
    hiringManager: "",
    dateOpened: "",
    requiredStartDate: "",
    employmentType: "Permanent",
    status: "Open",
    priority: "Medium",
    reasonForVacancy: "",
    budgetedSalary: null,
    applicationsReceived: null,
    candidatesShortlisted: null,
    interviewsConducted: null,
    offersMade: null,
    offersAccepted: null,
    offersDeclined: null,
    shortlistingDate: "",
    interviewDate: "",
    offerDate: "",
    acceptanceDate: "",
    filledDate: "",
    recruitmentCost: null,
    hiringRelatedCosts: null,
  };
}

/**
 * Section 6 - Vacancies / Recruitment. Each vacancy carries its own pipeline and
 * dates, so Time to Fill and Offer Acceptance are computed rather than typed
 * (Section 15). Cost per Hire stays blank when no cost was captured, rather than
 * defaulting to zero. The whole pipeline now lives inside one editable block.
 */
export function HrVacancySection({
  data,
  kpis,
  onChange,
}: {
  data: HrVacancyData;
  kpis: Kpi[];
  onChange: (data: HrVacancyData) => void;
}) {
  const timeToFillKpi = kpis.find((k) => k.id === HR_KPI_IDS.timeToFill);
  const costKpi = kpis.find((k) => k.id === HR_KPI_IDS.costPerHire);
  const offerKpi = kpis.find((k) => k.id === HR_KPI_IDS.offerAcceptance);
  const openKpi = kpis.find((k) => k.id === HR_KPI_IDS.openVacancies);
  const summary = summariseRecruitment(data);

  const columns: SummaryColumn<Vacancy>[] = [
    { key: "vacancyId", label: "Vacancy ID", render: (row) => row.vacancyId || "New vacancy" },
    { key: "position", label: "Position", render: (row) => row.position || "-" },
    { key: "department", label: "Department", render: (row) => departmentDisplayName(row.department) },
    { key: "status", label: "Status", render: (row) => row.status },
    { key: "priority", label: "Priority", render: (row) => row.priority },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  if (data.notApplicable) {
    return (
      <div className="flex flex-col gap-4">
        <HrNotApplicableToggle checked onChange={(v) => onChange({ ...data, notApplicable: v })} what="Vacancy reporting" />
        <p className="text-sm text-ink-soft/50">
          Vacancies are marked Not Applicable for this period, so no recruitment figures will be reported.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <HrNotApplicableToggle
        checked={data.notApplicable}
        onChange={(v) => onChange({ ...data, notApplicable: v })}
        what="Vacancy reporting"
      />

<SectionPanel
  previewStatus={previewStatus}
  items={[
          { kpi: timeToFillKpi, value: summary?.timeToFillDays ?? null, emptyNote: "Time to Fill needs at least one vacancy with a filled date." },
          { kpi: costKpi, value: summary?.costPerHire ?? null, emptyNote: "Cost per Hire: no recruitment costs captured this period." },
          { kpi: offerKpi, value: summary?.offerAcceptancePct ?? null, emptyNote: "Offer acceptance needs at least one offer made." },
          { kpi: openKpi, value: summary?.openVacancies ?? null, emptyNote: "Add at least one vacancy." },
        ]}
  preview={(items) => <HrWarningPreview
        items={items}
      />}
  figures={<>
{summary && (
        <HrFieldset title="Calculated recruitment" description="Derived by the engine from the vacancies above.">
          <ReadOnlyStat label="Open vacancies" value={summary.openVacancies} />
          <ReadOnlyStat label="Filled this period" value={summary.filledVacancies} />
          <ReadOnlyStat label="Time to Fill" value={summary.timeToFillDays} suffix=" days" fallback="No vacancies filled in period" />
          <ReadOnlyStat label="Cost per Hire" value={summary.costPerHire} prefix="R" fallback="Data not available" />
          <ReadOnlyStat label="Offers made" value={summary.offersMade} />
          <ReadOnlyStat label="Offer acceptance rate" value={summary.offerAcceptancePct} suffix="%" fallback="No offers made" />
          <ReadOnlyStat label="Critical vacancies open" value={summary.criticalOpen} />
        </HrFieldset>
      )}
</>}
/>

<EditableRegister<Vacancy>
        title="Vacancies & recruitment pipeline"
        description="One block per vacancy. Dates and counts stay facts; the engine derives the recruitment KPIs."
        addLabel="Add vacancy"
        rows={data.vacancies}
        onChange={(vacancies) => onChange({ ...data, vacancies })}
        blank={blankVacancy}
        columns={columns}
        nameFor={(row) => `vacancy "${row.vacancyId || row.position || "untitled"}"`}
        validate={(draft, others) => {
          const issues: string[] = [];
          if (!draft.vacancyId.trim()) issues.push("Vacancy ID is required.");
          if (!draft.position.trim()) issues.push("Position is required.");
          if (!draft.hiringManager.trim()) issues.push("Hiring manager is required.");
          if (!draft.dateOpened) issues.push("Date opened is required.");
          if (others.some((v) => v.vacancyId.trim().toLowerCase() === draft.vacancyId.trim().toLowerCase())) {
            issues.push(`Duplicate vacancy ID "${draft.vacancyId}".`);
          }
          if (draft.offersAccepted !== null && draft.offersMade !== null && draft.offersAccepted > draft.offersMade) {
            issues.push("Offers accepted cannot be greater than offers made.");
          }
          return issues;
        }}
        searchKeys={["vacancyId", "position", "hiringManager", "reasonForVacancy", "location"]}
        searchLabel="Search vacancies"
        statusKey="status"
        statuses={STATUSES}
        ownerKey="hiringManager"
        owners={[...new Set(data.vacancies.map((v) => v.hiringManager).filter(Boolean))]}
        dateKey="dateOpened"
        extraFields={[
          { key: "department", label: "Department", options: DEPARTMENT_OPTIONS },
          { key: "priority", label: "Priority", options: PRIORITIES },
          { key: "employmentType", label: "Employment type", options: EMPLOYMENT_TYPES },
        ]}
        editFields={(source, patch) => (
          <>
            <HrFieldset title="Vacancy record">
              <HrTextField label="Vacancy ID" value={source.vacancyId} onChange={(v) => patch({ vacancyId: v })} required />
              <HrTextField label="Position" value={source.position} onChange={(v) => patch({ position: v })} required />
              <HrSelectField label="Department" value={source.department} options={DEPARTMENT_OPTIONS} onChange={(v) => patch({ department: v })} required />
              <HrTextField label="Location" value={source.location} onChange={(v) => patch({ location: v })} />
              <HrTextField label="Hiring manager" value={source.hiringManager} onChange={(v) => patch({ hiringManager: v })} required />
              <HrTextField label="Date opened" type="date" value={source.dateOpened} onChange={(v) => patch({ dateOpened: v })} required />
              <HrTextField label="Required start date" type="date" value={source.requiredStartDate} onChange={(v) => patch({ requiredStartDate: v })} />
              <HrSelectField label="Employment type" value={source.employmentType} options={EMPLOYMENT_TYPES} onChange={(v) => patch({ employmentType: v })} />
              <HrSelectField label="Vacancy status" value={source.status} options={STATUSES} onChange={(v) => patch({ status: v })} required />
              <HrSelectField label="Priority" value={source.priority} options={PRIORITIES} onChange={(v) => patch({ priority: v })} />
              <div className="sm:col-span-2">
                <HrTextField label="Reason for vacancy" value={source.reasonForVacancy} onChange={(v) => patch({ reasonForVacancy: v })} />
              </div>
              <HrNumberField label="Budgeted salary" value={source.budgetedSalary} onChange={(v) => patch({ budgetedSalary: v })} prefix="R" />
            </HrFieldset>

            <HrFieldset title="Recruitment pipeline">
              <HrNumberField label="Applications received" value={source.applicationsReceived} onChange={(v) => patch({ applicationsReceived: v })} />
              <HrNumberField label="Candidates shortlisted" value={source.candidatesShortlisted} onChange={(v) => patch({ candidatesShortlisted: v })} />
              <HrNumberField label="Interviews conducted" value={source.interviewsConducted} onChange={(v) => patch({ interviewsConducted: v })} />
              <HrNumberField label="Offers made" value={source.offersMade} onChange={(v) => patch({ offersMade: v })} />
              <HrNumberField label="Offers accepted" value={source.offersAccepted} onChange={(v) => patch({ offersAccepted: v })} />
              <HrNumberField label="Offers declined" value={source.offersDeclined} onChange={(v) => patch({ offersDeclined: v })} />
            </HrFieldset>

            <HrFieldset title="Recruitment dates">
              <HrTextField label="Shortlisting date" type="date" value={source.shortlistingDate} onChange={(v) => patch({ shortlistingDate: v })} />
              <HrTextField label="Interview date" type="date" value={source.interviewDate} onChange={(v) => patch({ interviewDate: v })} />
              <HrTextField label="Offer date" type="date" value={source.offerDate} onChange={(v) => patch({ offerDate: v })} />
              <HrTextField label="Acceptance date" type="date" value={source.acceptanceDate} onChange={(v) => patch({ acceptanceDate: v })} />
              <HrTextField label="Filled date" type="date" value={source.filledDate} onChange={(v) => patch({ filledDate: v })} hint="Required for Time to Fill when the vacancy is filled or closed." />
            </HrFieldset>

            <HrFieldset title="Recruitment cost">
              <HrNumberField label="Recruitment cost" value={source.recruitmentCost} onChange={(v) => patch({ recruitmentCost: v })} prefix="R" />
              <HrNumberField label="Other hiring-related costs" value={source.hiringRelatedCosts} onChange={(v) => patch({ hiringRelatedCosts: v })} prefix="R" />
              <p className="col-span-full text-[11px] text-ink-soft/40">
                Cost per Hire = (recruitment cost + hiring-related costs) ÷ filled vacancies. If no costs are captured the
                KPI reports &quot;Data not available&quot; rather than R0.
              </p>
            </HrFieldset>
          </>
        )}
        readOnly={(source) => (
          <>
            <ReadOnlyField label="Department" value={departmentDisplayName(source.department)} />
            <ReadOnlyField label="Location" value={source.location || "-"} />
            <ReadOnlyField label="Hiring manager" value={source.hiringManager || "-"} />
            <ReadOnlyField label="Date opened" value={source.dateOpened || "-"} />
            <ReadOnlyField label="Required start date" value={source.requiredStartDate || "-"} />
            <ReadOnlyField label="Employment type" value={source.employmentType} />
            <ReadOnlyField label="Priority" value={source.priority} />
            <ReadOnlyField label="Reason for vacancy" value={source.reasonForVacancy || "-"} />
            <ReadOnlyField label="Budgeted salary" value={source.budgetedSalary === null ? "-" : `R${source.budgetedSalary}`} />
            <ReadOnlyField label="Applications received" value={source.applicationsReceived ?? "-"} />
            <ReadOnlyField label="Candidates shortlisted" value={source.candidatesShortlisted ?? "-"} />
            <ReadOnlyField label="Interviews conducted" value={source.interviewsConducted ?? "-"} />
            <ReadOnlyField label="Offers made" value={source.offersMade ?? "-"} />
            <ReadOnlyField label="Offers accepted" value={source.offersAccepted ?? "-"} />
            <ReadOnlyField label="Offers declined" value={source.offersDeclined ?? "-"} />
            <ReadOnlyField label="Filled date" value={source.filledDate || "-"} />
            <ReadOnlyField label="Recruitment cost" value={source.recruitmentCost === null ? "-" : `R${source.recruitmentCost}`} />
            <ReadOnlyField label="Other hiring-related costs" value={source.hiringRelatedCosts === null ? "-" : `R${source.hiringRelatedCosts}`} />
          </>
        )}
        derived={(source) => {
          const days = source.filledDate && source.dateOpened
            ? Math.round((new Date(source.filledDate).getTime() - new Date(source.dateOpened).getTime()) / 86400000)
            : null;
          return (
            <div className="sm:col-span-3 rounded-xl bg-ink/[0.03] px-3 py-2 text-[11px] text-ink-soft/60">
              {days === null
                ? "Time to Fill needs both a date opened and a filled date."
                : `Time to fill: ${days} days. Cost per Hire = (recruitment cost + hiring-related costs) ÷ filled vacancies; no cost means "Data not available", never R0.`}
            </div>
          );
        }}
      />

{summary && summary.pastRequiredStart.length > 0 && (
        <div className="rounded-2xl border border-butter-dark/40 bg-butter/20 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/60">Past required start date</p>
          <ul className="mt-2 flex flex-col gap-1">
            {summary.pastRequiredStart.map((v) => (
              <li key={v.vacancyId} className="text-xs text-ink-soft/70">
                <span className="font-medium text-ink">{v.vacancyId} {v.position}</span> · was required to start{" "}
                {new Date(v.requiredStartDate).toLocaleDateString("en-ZA")} and is still open
              </li>
            ))}
          </ul>
        </div>
      )}

{summary && summary.repeatedRejections.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">Repeated offer rejection</p>
          <ul className="mt-2 flex flex-col gap-1">
            {summary.repeatedRejections.map((v) => (
              <li key={v.vacancyId} className="text-xs text-rose-800">
                <span className="font-medium">{v.vacancyId} {v.position}</span> · {v.declined} offers declined
              </li>
            ))}
          </ul>
        </div>
      )}

<HrFieldset title="Vacancy commentary">
        <div className="col-span-full">
          <HrTextArea
            label="Vacancy Commentary"
            rows={3}
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            placeholder="Note hard-to-fill roles, budget constraints, or offer declines."
          />
        </div>
      </HrFieldset>
    </div>
  );
}

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ReadOnlyStat({ label, value, suffix, prefix, fallback }: { label: string; value: number | null; suffix?: string; prefix?: string; fallback?: string }) {
  const shown =
    value === null ? "Not available" : `${prefix ?? ""}${value.toLocaleString("en-ZA")}${suffix ?? ""}`;
  if (useInSectionPanel()) return <PanelFigure label={label} value={shown} />;
  return (
    <div className="flex flex-col">
      <span className="text-xs font-medium text-ink-soft/60">{label}</span>
      <span className="text-lg font-bold text-ink">
        {value === null ? (
          <span className="text-sm font-normal text-ink-soft/40">{fallback ?? "Not available"}</span>
        ) : (
          `${prefix ?? ""}${value.toLocaleString("en-ZA", { maximumFractionDigits: 0 })}${suffix ?? ""}`
        )}
      </span>
    </div>
  );
}
