/**
 * CSV column definitions for the seven Operations registers.
 *
 * The workbook importer remains the way a whole term is loaded from the
 * reporting spreadsheet. These specs cover a single register edited as a flat
 * table, and use the same wizard, template and export as every other
 * department. Every vocabulary comes from OperationsConfig: an unknown course,
 * outcome, reason or status is rejected with the approved list rather than
 * quietly creating a new category.
 */
import type { OperationsConfig } from "../types/operations";
import type {
  AssetRecord,
  AttendanceRecord,
  CompletionRecord,
  DropoutRecord,
  EnrolmentRecord,
  ProjectRecord,
  TrainingRecord,
} from "../types/operations";
import { coerceCsvRow, type CsvFieldSpec, type CsvRegisterSpec } from "./csvRegister";

const ENROLMENT_STATUSES = ["Enrolled", "In Progress", "Waitlisted", "Withdrawn", "Completed"] as const;
const PROJECT_STATUSES = ["Not Started", "On Track", "At Risk", "Delayed", "Completed"] as const;
const ASSET_STATUSES = ["In Use", "Idle", "Maintenance", "Disposed", "Not Yet In Service"] as const;

const text = (
  key: string,
  label: string,
  aliases: string[] = [],
  required = false,
  values?: readonly string[]
): CsvFieldSpec => ({ key, label, aliases, required, values });
const date = (key: string, label: string, required = false): CsvFieldSpec => ({
  key,
  label,
  required,
  type: "date",
  example: "2026-09-01",
});
const num = (key: string, label: string): CsvFieldSpec => ({ key, label, type: "number" });
const bool = (key: string, label: string): CsvFieldSpec => ({ key, label, type: "boolean", example: "No" });

function fieldsFor(config: OperationsConfig): Record<string, CsvFieldSpec[]> {
  return {
    enrolments: [
      text("learner", "Learner", ["Learner name"], true),
      text("course", "Course", ["Programme"], true),
      text("cohort", "Cohort", ["Intake"]),
      date("registrationDate", "Registration date"),
      { key: "status", label: "Status", values: ENROLMENT_STATUSES, example: "Enrolled" },
      text("fundingSource", "Funding source", ["Funder"]),
      text("facilitator", "Facilitator"),
      bool("isNewThisPeriod", "New this period"),
      text("notes", "Notes"),
    ].map((field) => (field.key === "course" ? { ...field, values: config.programmes } : field)),
    attendance: [
      text("course", "Course", ["Programme"], true),
      text("cohort", "Cohort", ["Intake"]),
      date("sessionDate", "Session date", true),
      text("facilitator", "Facilitator"),
      text("venue", "Venue"),
      num("registered", "Registered"),
      num("attended", "Attended"),
      num("excusedAbsences", "Excused absences"),
      text("notes", "Notes"),
    ],
    training: [
      text("course", "Course", ["Programme"], true),
      text("cohort", "Cohort", ["Intake"]),
      { key: "deliveryMode", label: "Delivery mode", values: config.deliveryModes, example: config.deliveryModes[0] },
      text("facilitator", "Facilitator"),
      date("startDate", "Start date"),
      date("endDate", "End date"),
      num("hours", "Contact hours",),
      num("capacity", "Capacity"),
      num("learnersStarted", "Learners started"),
      text("notes", "Notes"),
    ],
    completion: [
      text("learner", "Learner", ["Learner name"], true),
      text("course", "Course", ["Programme"], true),
      text("cohort", "Cohort", ["Intake"]),
      date("completionDate", "Completion date"),
      { key: "outcome", label: "Outcome", values: config.completionOutcomes, example: config.completionOutcomes[0] },
      text("assessmentResult", "Assessment result"),
      bool("certified", "Certified"),
      text("notes", "Notes"),
    ],
    dropouts: [
      text("learner", "Learner", ["Learner name"], true),
      text("course", "Course", ["Programme"], true),
      text("cohort", "Cohort", ["Intake"]),
      date("withdrawalDate", "Withdrawal date"),
      { key: "reason", label: "Reason", values: config.dropoutReasons, example: config.dropoutReasons[0] },
      text("reasonDetail", "Reason detail"),
      num("weeksCompleted", "Weeks completed"),
      bool("reEnrolled", "Re-enrolled"),
      text("followUpOwner", "Follow-up owner"),
      text("notes", "Notes"),
    ],
    projects: [
      text("projectName", "Project name", ["Name"], true),
      { key: "type", label: "Type", values: config.projectTypes, example: config.projectTypes[0] },
      { key: "status", label: "Status", values: PROJECT_STATUSES, example: "On Track" },
      date("startDate", "Start date"),
      date("plannedEndDate", "Planned end date"),
      date("actualEndDate", "Actual end date"),
      date("lastReviewed", "Last reviewed"),
      num("beneficiaries", "Beneficiaries"),
      text("linkedCourse", "Linked course", ["Course"]),
      text("lead", "Lead"),
      text("notes", "Notes"),
    ],
    assets: [
      text("assetName", "Asset name", ["Name"], true),
      text("assetTag", "Asset tag", ["Serial", "Tag"], true),
      { key: "category", label: "Category", values: config.assetCategories, example: config.assetCategories[0] },
      text("location", "Location"),
      date("acquisitionDate", "Acquisition date"),
      num("replacementValue", "Replacement value"),
      text("condition", "Condition"),
      { key: "status", label: "Status", values: ASSET_STATUSES, example: "In Use" },
      text("custodian", "Custodian"),
      date("disposalDate", "Disposal date"),
      text("notes", "Notes"),
    ],
  };
}

function build<T>(
  id: string,
  label: string,
  fields: CsvFieldSpec[],
  record: (data: Record<string, unknown>, makeId: () => string) => T,
  serialise: (record: T) => Record<string, string | number | boolean | null | undefined>,
  rules: (data: Record<string, unknown>) => string[] = () => []
): CsvRegisterSpec<T> {
  return {
    id,
    label,
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      for (const message of rules(data)) issues.push({ field: "Row", message });
      if (issues.length) return { issues };
      return { record: record(data, makeId) };
    },
    serialise,
  };
}

const str = (data: Record<string, unknown>, key: string) => String(data[key] ?? "");
const val = (data: Record<string, unknown>, key: string) => (data[key] as number | null) ?? null;

export function operationsCsvSpecs(config: OperationsConfig) {
  const f = fieldsFor(config);
  return {
    enrolments: build<EnrolmentRecord>(
      "operations-enrolments",
      "Enrolments",
      f.enrolments,
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        learner: str(d, "learner"),
        course: str(d, "course"),
        cohort: str(d, "cohort"),
        registrationDate: str(d, "registrationDate"),
        status: (d.status ?? "") as EnrolmentRecord["status"],
        fundingSource: str(d, "fundingSource"),
        facilitator: str(d, "facilitator"),
        isNewThisPeriod: d.isNewThisPeriod === true,
        notes: str(d, "notes"),
      }),
      (r) => ({
        learner: r.learner,
        course: r.course,
        cohort: r.cohort,
        registrationDate: r.registrationDate,
        status: r.status,
        fundingSource: r.fundingSource,
        facilitator: r.facilitator,
        isNewThisPeriod: r.isNewThisPeriod ? "Yes" : "No",
        notes: r.notes,
      })
    ),
    attendance: build<AttendanceRecord>(
      "operations-attendance",
      "Attendance sessions",
      f.attendance,
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        course: str(d, "course"),
        cohort: str(d, "cohort"),
        sessionDate: str(d, "sessionDate"),
        facilitator: str(d, "facilitator"),
        venue: str(d, "venue"),
        registered: val(d, "registered"),
        attended: val(d, "attended"),
        excusedAbsences: val(d, "excusedAbsences"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        course: r.course,
        cohort: r.cohort,
        sessionDate: r.sessionDate,
        facilitator: r.facilitator,
        venue: r.venue,
        registered: r.registered,
        attended: r.attended,
        excusedAbsences: r.excusedAbsences,
        notes: r.notes,
      }),
      (d) =>
        typeof d.attended === "number" && typeof d.registered === "number" && d.attended > d.registered
          ? ["Attended cannot exceed registered"]
          : []
    ),
    training: build<TrainingRecord>(
      "operations-training",
      "Training delivery",
      f.training,
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        course: str(d, "course"),
        cohort: str(d, "cohort"),
        deliveryMode: (d.deliveryMode ?? "") as TrainingRecord["deliveryMode"],
        facilitator: str(d, "facilitator"),
        startDate: str(d, "startDate"),
        endDate: str(d, "endDate"),
        hours: val(d, "hours"),
        capacity: val(d, "capacity"),
        learnersStarted: val(d, "learnersStarted"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        course: r.course,
        cohort: r.cohort,
        deliveryMode: r.deliveryMode,
        facilitator: r.facilitator,
        startDate: r.startDate,
        endDate: r.endDate,
        hours: r.hours,
        capacity: r.capacity,
        learnersStarted: r.learnersStarted,
        notes: r.notes,
      })
    ),
    completion: build<CompletionRecord>(
      "operations-completion",
      "Completion outcomes",
      f.completion,
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        learner: str(d, "learner"),
        course: str(d, "course"),
        cohort: str(d, "cohort"),
        completionDate: str(d, "completionDate"),
        outcome: (d.outcome ?? "") as CompletionRecord["outcome"],
        assessmentResult: str(d, "assessmentResult"),
        certified: d.certified === true,
        notes: str(d, "notes"),
      }),
      (r) => ({
        learner: r.learner,
        course: r.course,
        cohort: r.cohort,
        completionDate: r.completionDate,
        outcome: r.outcome,
        assessmentResult: r.assessmentResult,
        certified: r.certified ? "Yes" : "No",
        notes: r.notes,
      })
    ),
    dropouts: build<DropoutRecord>(
      "operations-dropouts",
      "Dropouts",
      f.dropouts,
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        learner: str(d, "learner"),
        course: str(d, "course"),
        cohort: str(d, "cohort"),
        withdrawalDate: str(d, "withdrawalDate"),
        reason: (d.reason ?? "") as DropoutRecord["reason"],
        reasonDetail: str(d, "reasonDetail"),
        weeksCompleted: val(d, "weeksCompleted"),
        reEnrolled: d.reEnrolled === true,
        followUpOwner: str(d, "followUpOwner"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        learner: r.learner,
        course: r.course,
        cohort: r.cohort,
        withdrawalDate: r.withdrawalDate,
        reason: r.reason,
        reasonDetail: r.reasonDetail,
        weeksCompleted: r.weeksCompleted,
        reEnrolled: r.reEnrolled ? "Yes" : "No",
        followUpOwner: r.followUpOwner,
        notes: r.notes,
      })
    ),
    projects: build<ProjectRecord>(
      "operations-projects",
      "Projects",
      f.projects,
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        projectName: str(d, "projectName"),
        type: (d.type ?? "") as ProjectRecord["type"],
        status: (d.status ?? "") as ProjectRecord["status"],
        startDate: str(d, "startDate"),
        plannedEndDate: str(d, "plannedEndDate"),
        actualEndDate: str(d, "actualEndDate"),
        lastReviewed: str(d, "lastReviewed"),
        beneficiaries: val(d, "beneficiaries"),
        linkedCourse: str(d, "linkedCourse"),
        lead: str(d, "lead"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        projectName: r.projectName,
        type: r.type,
        status: r.status,
        startDate: r.startDate,
        plannedEndDate: r.plannedEndDate,
        actualEndDate: r.actualEndDate,
        lastReviewed: r.lastReviewed,
        beneficiaries: r.beneficiaries,
        linkedCourse: r.linkedCourse,
        lead: r.lead,
        notes: r.notes,
      })
    ),
    assets: build<AssetRecord>(
      "operations-assets",
      "Assets",
      f.assets,
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        assetName: str(d, "assetName"),
        assetTag: str(d, "assetTag"),
        category: str(d, "category"),
        location: str(d, "location"),
        acquisitionDate: str(d, "acquisitionDate"),
        replacementValue: val(d, "replacementValue"),
        condition: str(d, "condition"),
        status: (d.status ?? "") as AssetRecord["status"],
        custodian: str(d, "custodian"),
        disposalDate: str(d, "disposalDate"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        assetName: r.assetName,
        assetTag: r.assetTag,
        category: r.category,
        location: r.location,
        acquisitionDate: r.acquisitionDate,
        replacementValue: r.replacementValue,
        condition: r.condition,
        status: r.status,
        custodian: r.custodian,
        disposalDate: r.disposalDate,
        notes: r.notes,
      }),
      (d) =>
        d.status === "Disposed" && !d.disposalDate ? ["A disposed asset needs a disposal date"] : []
    ),
  };
}
