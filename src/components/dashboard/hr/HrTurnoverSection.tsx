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
  HrSubheading,
  HrTextArea,
  HrTextField,
} from "./HrFields";
import { EditableRegister } from "../EditableRegister";
import { ReadOnlyField, type SummaryColumn } from "../RecordBlock";
import { formatTimestamp } from "../../../data/format";
import { EXIT_REASONS, type EmploymentType, type ExitRecord, type HrTurnoverData, type NewHire } from "../../../types/hr";
import { calculateTurnoverRate, HR_KPI_IDS, summariseExits } from "../../../data/hrEngine";
import { HrNotApplicableToggle, HrWarningPreview } from "./HrSectionChrome";

const EMPLOYMENT_TYPES: readonly EmploymentType[] = ["Permanent", "Contract", "Part-time", "Intern", "Learner"];

/**
 * Section 4 - Turnover / employee movements.
 *
 * Movements are captured per employee, by employee code (Section 26), and the
 * turnover rate is derived - HR never types the percentage (Sections 10/11).
 * Both movement lists use the shared block register: Save commits a record,
 * Cancel discards it, Remove asks first, and one block is open at a time.
 */
export function HrTurnoverSection({
  data,
  kpis,
  onChange,
}: {
  data: HrTurnoverData;
  kpis: Kpi[];
  onChange: (data: HrTurnoverData) => void;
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
  const turnoverKpi = kpis.find((k) => k.id === HR_KPI_IDS.turnover);
  const rate = calculateTurnoverRate(data, null);
  const summary = summariseExits(data);

  const hireColumns: SummaryColumn<NewHire>[] = [
    { key: "employeeCode", label: "Employee code", render: (row) => row.employeeCode || "New employee" },
    { key: "position", label: "Position", render: (row) => row.position || "-" },
    { key: "department", label: "Department", render: (row) => departmentDisplayName(row.department) },
    { key: "startDate", label: "Start date", render: (row) => row.startDate || "-" },
    { key: "employmentType", label: "Type", render: (row) => row.employmentType },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  const exitColumns: SummaryColumn<ExitRecord>[] = [
    { key: "employeeCode", label: "Employee code", render: (row) => row.employeeCode || "New exit" },
    { key: "position", label: "Position", render: (row) => row.position || "-" },
    { key: "department", label: "Department", render: (row) => departmentDisplayName(row.department) },
    { key: "exitDate", label: "Exit date", render: (row) => row.exitDate || "-" },
    { key: "reason", label: "Reason", render: (row) => row.reason },
    { key: "createdAt", label: "Created", render: (row) => formatTimestamp(row.createdAt) },
  ];

  if (data.notApplicable) {
    return (
      <div className="flex flex-col gap-4">
        <HrNotApplicableToggle checked onChange={(v) => onChange({ ...data, notApplicable: v })} what="Turnover reporting" />
        <p className="text-sm text-ink-soft/50">
          Turnover is marked Not Applicable for this period, so no turnover rate will be calculated or reported.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <HrNotApplicableToggle
        checked={data.notApplicable}
        onChange={(v) => onChange({ ...data, notApplicable: v })}
        what="Turnover reporting"
      />

<SectionPanel
  previewStatus={previewStatus}
  items={[
          {
            kpi: turnoverKpi,
            value: rate,
            emptyNote: "Enter average headcount and at least the movement records.",
          },
        ]}
  preview={(items) => <HrWarningPreview
        items={items}
      />}
  figures={<>
<HrFieldset title="Calculated movement" description="Derived by the engine from the records above.">
        <HrSubheading>Movement summary</HrSubheading>
        <ReadOnlyStat label="Turnover rate" value={rate} suffix="%" fallback="Needs average headcount" />
        <ReadOnlyStat label="New hires" value={summary.newHires} />
        <ReadOnlyStat label="Exits" value={summary.total} />
        <ReadOnlyStat label="Net change" value={summary.netChange} />
        <ReadOnlyStat label="Voluntary exits" value={summary.voluntary} />
        <ReadOnlyStat label="Involuntary exits" value={summary.involuntary} />
        <ReadOnlyStat label="Exit interviews completed" value={summary.exitInterviewsCompleted} suffix={`/ ${summary.total}`} fallback="No exits" />
      </HrFieldset>
</>}
/>

<HrFieldset
        title="Headcount basis"
        description="Average headcount is the denominator for the turnover rate. Without it the rate cannot be derived."
      >
        <HrNumberField
          label="Average headcount for period"
          value={data.averageHeadcount}
          onChange={(v) => onChange({ ...data, averageHeadcount: v })}
          min={1}
        />
      </HrFieldset>

<EditableRegister<NewHire>
        title="New employees"
        description="One block per employee who joined during the period."
        addLabel="Add new employee"
        rows={data.newHires}
        onChange={(newHires) => change({ newHires })}
        blank={() => ({
          id: newId("hire"),
          createdAt: new Date().toISOString(),
          employeeCode: "",
          department: "Human Resources",
          position: "",
          startDate: "",
          employmentType: "Permanent",
        })}
        columns={hireColumns}
        nameFor={(row) => `new employee "${row.employeeCode || "untitled"}"`}
        validate={(draft, others) => {
          const issues: string[] = [];
          if (!draft.employeeCode.trim()) issues.push("Employee code is required.");
          if (!draft.startDate) issues.push("Start date is required.");
          if (others.some((r) => r.employeeCode.trim().toLowerCase() === draft.employeeCode.trim().toLowerCase())) {
            issues.push(`Duplicate employee code "${draft.employeeCode}".`);
          }
          return issues;
        }}
        searchKeys={["employeeCode", "position", "department"]}
        searchLabel="Search new employees"
        ownerKey="department"
        owners={DEPARTMENT_OPTIONS}
        dateKey="startDate"
        extraFields={[
          { key: "department", label: "Department", options: DEPARTMENT_OPTIONS },
          { key: "employmentType", label: "Employment type", options: EMPLOYMENT_TYPES },
        ]}
        editFields={(source, patch) => (
          <div className="sm:col-span-3 flex flex-col gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">New employee</p>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <HrTextField label="Employee code" value={source.employeeCode} onChange={(v) => patch({ employeeCode: v })} required />
              <HrSelectField label="Department" value={source.department} options={DEPARTMENT_OPTIONS} onChange={(v) => patch({ department: v })} />
              <HrTextField label="Position" value={source.position} onChange={(v) => patch({ position: v })} />
              <HrTextField label="Start date" type="date" value={source.startDate} onChange={(v) => patch({ startDate: v })} required />
              <HrSelectField label="Employment type" value={source.employmentType} options={EMPLOYMENT_TYPES} onChange={(v) => patch({ employmentType: v })} />
            </div>
          </div>
        )}
        readOnly={(source) => (
          <>
            <ReadOnlyField label="Position" value={source.position || "-"} />
            <ReadOnlyField label="Department" value={departmentDisplayName(source.department)} />
            <ReadOnlyField label="Start date" value={source.startDate || "-"} />
            <ReadOnlyField label="Employment type" value={source.employmentType} />
          </>
        )}
      />

<EditableRegister<ExitRecord>
        title="Employee exits"
        description="One block per employee who left. Interview completion is recorded with the exit."
        addLabel="Add exit"
        rows={data.exits}
        onChange={(exits) => change({ exits })}
        blank={() => ({
          id: newId("exit"),
          createdAt: new Date().toISOString(),
          employeeCode: "",
          department: "Human Resources",
          position: "",
          exitDate: "",
          reason: "Resignation",
          exitInterviewCompleted: false,
        })}
        columns={exitColumns}
        nameFor={(row) => `exit for "${row.employeeCode || "untitled"}"`}
        validate={(draft, others) => {
          const issues: string[] = [];
          if (!draft.employeeCode.trim()) issues.push("Employee code is required.");
          if (!draft.exitDate) issues.push("Exit date is required.");
          if (others.some((r) => r.employeeCode.trim().toLowerCase() === draft.employeeCode.trim().toLowerCase())) {
            issues.push(`Duplicate employee code "${draft.employeeCode}".`);
          }
          return issues;
        }}
        searchKeys={["employeeCode", "position", "reason"]}
        searchLabel="Search exits"
        ownerKey="department"
        owners={DEPARTMENT_OPTIONS}
        dateKey="exitDate"
        extraFields={[
          { key: "department", label: "Department", options: DEPARTMENT_OPTIONS },
          { key: "reason", label: "Reason", options: EXIT_REASONS },
        ]}
        editFields={(source, patch) => (
          <div className="sm:col-span-3 flex flex-col gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Exit record</p>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <HrTextField label="Employee code" value={source.employeeCode} onChange={(v) => patch({ employeeCode: v })} required />
              <HrSelectField label="Department" value={source.department} options={DEPARTMENT_OPTIONS} onChange={(v) => patch({ department: v })} />
              <HrTextField label="Position" value={source.position} onChange={(v) => patch({ position: v })} />
              <HrTextField label="Exit date" type="date" value={source.exitDate} onChange={(v) => patch({ exitDate: v })} required />
              <HrSelectField label="Exit reason" value={source.reason} options={EXIT_REASONS} onChange={(v) => patch({ reason: v })} />
              <label className="flex items-center gap-2 pb-2">
                <input
                  type="checkbox"
                  checked={source.exitInterviewCompleted}
                  onChange={(e) => patch({ exitInterviewCompleted: e.target.checked })}
                  className="h-4 w-4 rounded border-ink/20 accent-ink"
                />
                <span className="text-xs text-ink-soft/60">Exit interview done</span>
              </label>
            </div>
          </div>
        )}
        readOnly={(source) => (
          <>
            <ReadOnlyField label="Position" value={source.position || "-"} />
            <ReadOnlyField label="Department" value={departmentDisplayName(source.department)} />
            <ReadOnlyField label="Exit date" value={source.exitDate || "-"} />
            <ReadOnlyField label="Exit reason" value={source.reason} />
            <ReadOnlyField label="Exit interview" value={source.exitInterviewCompleted ? "Completed" : "Not completed"} />
          </>
        )}
      />

<HrFieldset title="Turnover commentary">
        <div className="col-span-full">
          <HrTextArea
            label="Turnover Commentary"
            rows={3}
            value={data.commentary}
            onChange={(v) => onChange({ ...data, commentary: v })}
            placeholder="Explain the drivers behind any exits, and the net effect on capacity."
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
        {value === null ? (
          <span className="text-sm font-normal text-ink-soft/40">{fallback ?? "Not available"}</span>
        ) : (
          `${value}${suffix ?? ""}`
        )}
      </span>
    </div>
  );
}
