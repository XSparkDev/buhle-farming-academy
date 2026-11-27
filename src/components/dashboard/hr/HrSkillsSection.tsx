import { useEffect, useRef } from "react";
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
import type {
  HrSkillsData,
  SkillPriority,
  SkillsGap,
  TrainingProgramme,
  TrainingStatus,
} from "../../../types/hr";
import { calculateTrainingCompletion, HR_KPI_IDS } from "../../../data/hrEngine";
import { HrNotApplicableToggle, HrWarningPreview } from "./HrSectionChrome";

const STATUSES: readonly TrainingStatus[] = ["Planned", "In Progress", "Completed", "Cancelled"];
const PRIORITIES: readonly SkillPriority[] = ["Low", "Medium", "High", "Critical"];

/**
 * Section 5 - Skills & Training. Completion rate is derived across programmes;
 * skills gaps and overdue programmes feed the EWS notes (Section 12/13).
 *
 * Both repeating lists use the shared block register, so one record is open at
 * a time, edits are saved explicitly, Remove always confirms and filters are
 * display-only. The derived figures and the warning preview are untouched.
 */
export function HrSkillsSection({
  data,
  kpis,
  onChange,
}: {
  data: HrSkillsData;
  kpis: Kpi[];
  onChange: (data: HrSkillsData) => void;
}) {
  // The two lists share one object. When both open records are saved together,
  // the second save has to build on the first rather than overwrite it.
  const latest = useRef(data);
  useEffect(() => {
    latest.current = data;
  });
  const change = (patch: Partial<typeof data>) => {
    latest.current = { ...latest.current, ...patch };
    onChange(latest.current);
  };
  const trainingKpi = kpis.find((k) => k.id === HR_KPI_IDS.trainingCompletion);
  const completion = calculateTrainingCompletion(data);

  const programmeColumns: SummaryColumn<TrainingProgramme>[] = [
    { key: "programme", label: "Programme", render: (row) => row.programme || "New programme" },
    { key: "provider", label: "Provider", render: (row) => row.provider || "-" },
    { key: "status", label: "Status", render: (row) => row.status },
    { key: "enrolled", label: "Enrolled", render: (row) => (row.enrolled === null ? "-" : String(row.enrolled)) },
    { key: "completed", label: "Completed", render: (row) => (row.completed === null ? "-" : String(row.completed)) },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  const gapColumns: SummaryColumn<SkillsGap>[] = [
    { key: "role", label: "Role", render: (row) => row.role || row.requiredSkill || "New gap" },
    { key: "department", label: "Department", render: (row) => departmentDisplayName(row.department) },
    { key: "requiredSkill", label: "Required skill", render: (row) => row.requiredSkill || "-" },
    { key: "priority", label: "Priority", render: (row) => row.priority },
    { key: "owner", label: "Owner", render: (row) => row.owner || "-" },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  if (data.notApplicable) {
    return (
      <div className="flex flex-col gap-4">
        <HrNotApplicableToggle checked onChange={(v) => onChange({ ...data, notApplicable: v })} what="Skills and training reporting" />
        <p className="text-sm text-ink-soft/50">
          Skills and training is marked Not Applicable for this period, so no training figures will be reported.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <HrNotApplicableToggle
        checked={data.notApplicable}
        onChange={(v) => onChange({ ...data, notApplicable: v })}
        what="Skills and training reporting"
      />

<SectionPanel
  previewStatus={previewStatus}
  items={[
          {
            kpi: trainingKpi,
            value: completion?.completionPct ?? null,
            emptyNote: "Add at least one programme with an enrolled count.",
          },
        ]}
  preview={(items) => <HrWarningPreview
        items={items}
      />}
  figures={<>
{completion && (
        <HrFieldset title="Calculated outcomes" description="Derived by the engine from the programmes above.">
          <ReadOnlyStat label="Total enrolled" value={completion.totalEnrolled} />
          <ReadOnlyStat label="Total completed" value={completion.totalCompleted} />
          <ReadOnlyStat label="Completion rate" value={completion.completionPct} suffix="%" />
          <ReadOnlyStat label="Programmes in progress" value={completion.inProgress} />
          <ReadOnlyStat label="Critical skills gaps" value={completion.criticalGaps} />
          <ReadOnlyStat label="Gaps without a development plan" value={completion.gapsWithoutPlan} fallback="None" />
        </HrFieldset>
      )}
</>}
/>

<HrFieldset title="Skills development">
        <HrNumberField
          label="Employees requiring training"
          value={data.employeesRequiringTraining}
          onChange={(v) => onChange({ ...data, employeesRequiringTraining: v })}
        />
      </HrFieldset>

<EditableRegister<TrainingProgramme>
        title="Training programmes"
        description="One block per programme. Completion is derived from the enrolled and completed counts."
        addLabel="Add programme"
        rows={data.programmes}
        onChange={(programmes) => change({ programmes })}
        blank={() => ({
          id: newId("prog"),
          createdAt: new Date().toISOString(),
          programme: "",
          provider: "",
          enrolled: null,
          completed: null,
          startDate: "",
          completionDate: "",
          status: "Planned",
        })}
        columns={programmeColumns}
        nameFor={(row) => `training programme "${row.programme || "untitled"}"`}
        validate={(draft) => {
          const issues: string[] = [];
          if (!draft.programme.trim()) issues.push("Programme name is required.");
          if (draft.completed !== null && draft.enrolled !== null && draft.completed > draft.enrolled) {
            issues.push("Completed cannot be greater than enrolled.");
          }
          return issues;
        }}
        searchKeys={["programme", "provider", "status"]}
        searchLabel="Search programmes"
        statusKey="status"
        statuses={STATUSES}
        ownerKey="provider"
        owners={[...new Set(data.programmes.map((p) => p.provider).filter(Boolean))]}
        dateKey="startDate"
        extraFields={[{ key: "status", label: "Status", options: STATUSES }]}
        editFields={(source, patch) => (
          <div className="sm:col-span-3 flex flex-col gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Programme details</p>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <HrTextField label="Programme" value={source.programme} onChange={(v) => patch({ programme: v })} required />
              <HrTextField label="Provider" value={source.provider} onChange={(v) => patch({ provider: v })} />
              <HrSelectField label="Status" value={source.status} options={STATUSES} onChange={(v) => patch({ status: v as TrainingStatus })} />
              <HrNumberField label="Enrolled" value={source.enrolled} onChange={(v) => patch({ enrolled: v })} />
              <HrNumberField label="Completed" value={source.completed} onChange={(v) => patch({ completed: v })} />
              <HrTextField label="Start date" type="date" value={source.startDate} onChange={(v) => patch({ startDate: v })} />
              <HrTextField label="Completion date" type="date" value={source.completionDate} onChange={(v) => patch({ completionDate: v })} />
            </div>
          </div>
        )}
        readOnly={(source) => (
          <>
            <ReadOnlyField label="Provider" value={source.provider || "-"} />
            <ReadOnlyField label="Enrolled" value={source.enrolled ?? "-"} />
            <ReadOnlyField label="Completed" value={source.completed ?? "-"} />
            <ReadOnlyField label="Start date" value={source.startDate || "-"} />
            <ReadOnlyField label="Completion date" value={source.completionDate || "-"} />
          </>
        )}
        derived={(source) => (
          <div className="sm:col-span-3 rounded-xl bg-ink/[0.03] px-3 py-2 text-[11px] text-ink-soft/60">
            {source.enrolled === null || source.completed === null
              ? "Enrolled and completed counts are both needed to derive this programme's completion."
              : `${source.completed} of ${source.enrolled} completed (${((source.completed / source.enrolled) * 100).toFixed(1)}%).`}
          </div>
        )}
      />

{completion && completion.overdueProgrammes.length > 0 && (
        <div className="rounded-2xl border border-butter-dark/40 bg-butter/20 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/60">Overdue training</p>
          <ul className="mt-2 flex flex-col gap-1">
            {completion.overdueProgrammes.map((o) => (
              <li key={o.programme} className="text-xs text-ink-soft/70">
                <span className="font-medium text-ink">{o.programme}</span> · {o.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

<EditableRegister<SkillsGap>
        title="Skills gaps"
        description="One block per gap. A blank development action is reported as a gap without a plan."
        addLabel="Add gap"
        rows={data.gaps}
        onChange={(gaps) => change({ gaps })}
        blank={() => ({
          id: newId("gap"),
          createdAt: new Date().toISOString(),
          department: "Human Resources",
          role: "",
          requiredSkill: "",
          currentLevel: "",
          requiredLevel: "",
          priority: "Medium",
          developmentAction: "",
          owner: "",
          targetDate: "",
        })}
        columns={gapColumns}
        nameFor={(row) => `skills gap "${row.requiredSkill || row.role || "untitled"}"`}
        validate={(draft) => {
          const issues: string[] = [];
          if (!draft.requiredSkill.trim()) issues.push("Required skill is required.");
          if (!draft.role.trim()) issues.push("Role is required.");
          return issues;
        }}
        searchKeys={["role", "requiredSkill", "developmentAction", "owner"]}
        searchLabel="Search skills gaps"
        ownerKey="owner"
        owners={[...new Set(data.gaps.map((g) => g.owner).filter(Boolean))]}
        dateKey="targetDate"
        extraFields={[
          { key: "department", label: "Department", options: DEPARTMENT_OPTIONS },
          { key: "priority", label: "Priority", options: PRIORITIES },
        ]}
        editFields={(source, patch) => (
          <>
            <div className="sm:col-span-3 flex flex-col gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Gap</p>
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                <HrSelectField label="Department" value={source.department} options={DEPARTMENT_OPTIONS} onChange={(v) => patch({ department: v as SkillsGap["department"] })} />
                <HrTextField label="Role" value={source.role} onChange={(v) => patch({ role: v })} required />
                <HrTextField label="Required skill" value={source.requiredSkill} onChange={(v) => patch({ requiredSkill: v })} required />
                <HrTextField label="Current level" value={source.currentLevel} onChange={(v) => patch({ currentLevel: v })} />
                <HrTextField label="Required level" value={source.requiredLevel} onChange={(v) => patch({ requiredLevel: v })} />
                <HrSelectField label="Priority" value={source.priority} options={PRIORITIES} onChange={(v) => patch({ priority: v as SkillPriority })} />
              </div>
            </div>
            <div className="sm:col-span-3 flex flex-col gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Development plan</p>
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                <HrTextField
                  label="Development action"
                  value={source.developmentAction}
                  onChange={(v) => patch({ developmentAction: v })}
                  hint="Leave blank to flag this gap as having no development plan."
                />
                <HrTextField label="Owner" value={source.owner} onChange={(v) => patch({ owner: v })} />
                <HrTextField label="Target completion" type="date" value={source.targetDate} onChange={(v) => patch({ targetDate: v })} />
              </div>
            </div>
          </>
        )}
        readOnly={(source) => (
          <>
            <ReadOnlyField label="Department" value={departmentDisplayName(source.department)} />
            <ReadOnlyField label="Current level" value={source.currentLevel || "-"} />
            <ReadOnlyField label="Required level" value={source.requiredLevel || "-"} />
            <ReadOnlyField label="Development action" value={source.developmentAction || "No plan captured"} />
            <ReadOnlyField label="Target completion" value={source.targetDate || "-"} />
          </>
        )}
      />

<p className="text-[11px] leading-relaxed text-ink-soft/40">
        Training warning thresholds (minimum completion rate, overdue programme limit) are not configured yet, so
        no automatic warning is raised for them (Section 13).
      </p>

<HrFieldset title="Skills commentary">
        <div className="col-span-full">
          <HrTextArea
            label="Skills Commentary"
            rows={3}
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            placeholder="Note priority skills gaps, funding constraints, or provider issues."
          />
        </div>
      </HrFieldset>
    </div>
  );
}

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ReadOnlyStat({ label, value, suffix, fallback }: { label: string; value: number | null; suffix?: string; fallback?: string }) {
  const shown =
    value === null ? "Not available" : `${""}${value.toLocaleString("en-ZA")}${suffix ?? ""}`;
  if (useInSectionPanel()) return <PanelFigure label={label} value={shown} />;
  return (
    <div className="flex flex-col">
      <span className="text-xs font-medium text-ink-soft/60">{label}</span>
      <span className="text-lg font-bold text-ink">
        {value === null ? <span className="text-sm font-normal text-ink-soft/40">{fallback ?? "Not available"}</span> : `${value}${suffix ?? ""}`}
      </span>
    </div>
  );
}
