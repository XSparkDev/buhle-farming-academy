/**
 * CSV column definitions for the four Academy registers.
 *
 * Vocabularies come from AcademyConfig, and a register row never carries a
 * derived rate: applications, acceptances and registrations are separate
 * counts, and the fill and competency rates stay calculated by the engine.
 */
import type {
  AcademyConfig,
  AssessmentRecord,
  CertificationRecord,
  IntakeRecord,
  ProgrammeRecord,
} from "../types/academy";
import { coerceCsvRow, type CsvFieldSpec, type CsvRegisterSpec } from "./csvRegister";

const text = (key: string, label: string, aliases: string[] = [], required = false): CsvFieldSpec => ({
  key,
  label,
  aliases,
  required,
});
const date = (key: string, label: string, required = false): CsvFieldSpec => ({
  key,
  label,
  required,
  type: "date",
  example: "2026-09-01",
});
const num = (key: string, label: string): CsvFieldSpec => ({ key, label, type: "number" });
const bool = (key: string, label: string): CsvFieldSpec => ({ key, label, type: "boolean", example: "No" });

function build<T>(
  id: string,
  label: string,
  fields: CsvFieldSpec[],
  record: (data: Record<string, unknown>, makeId: () => string) => T,
  serialise: (row: T) => Record<string, string | number | boolean | null | undefined>,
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

export function academyCsvSpecs(config: AcademyConfig) {
  return {
    programmes: build<ProgrammeRecord>(
      "academy-programmes",
      "Programmes",
      [
        text("name", "Programme name", ["Programme", "Name"], true),
        num("nqfLevel", "NQF level"),
        { key: "accreditingBody", label: "Accrediting body", values: config.accreditingBodies, example: config.accreditingBodies[0] },
        { key: "accreditationStatus", label: "Accreditation status", values: config.accreditationStatuses, example: config.accreditationStatuses[0] },
        date("accreditationExpiry", "Accreditation expiry"),
        { key: "status", label: "Status", values: config.programmeStatuses, example: config.programmeStatuses[0] },
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        name: str(d, "name"),
        nqfLevel: val(d, "nqfLevel"),
        accreditingBody: str(d, "accreditingBody"),
        accreditationStatus: (d.accreditationStatus ?? "") as ProgrammeRecord["accreditationStatus"],
        accreditationExpiry: str(d, "accreditationExpiry"),
        status: (d.status ?? "") as ProgrammeRecord["status"],
        notes: str(d, "notes"),
      }),
      (r) => ({
        name: r.name,
        nqfLevel: r.nqfLevel,
        accreditingBody: r.accreditingBody,
        accreditationStatus: r.accreditationStatus,
        accreditationExpiry: r.accreditationExpiry,
        status: r.status,
        notes: r.notes,
      })
    ),
    intakes: build<IntakeRecord>(
      "academy-intakes",
      "Intakes",
      [
        text("programme", "Programme", ["Programme name"], true),
        text("intake", "Intake", ["Intake label"], true),
        date("startDate", "Start date"),
        num("capacity", "Capacity"),
        num("applicationsReceived", "Applications received"),
        num("applicationsAccepted", "Applications accepted"),
        num("learnersRegistered", "Learners registered"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        programme: str(d, "programme"),
        intake: str(d, "intake"),
        startDate: str(d, "startDate"),
        capacity: val(d, "capacity"),
        applicationsReceived: val(d, "applicationsReceived"),
        applicationsAccepted: val(d, "applicationsAccepted"),
        learnersRegistered: val(d, "learnersRegistered"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        programme: r.programme,
        intake: r.intake,
        startDate: r.startDate,
        capacity: r.capacity,
        applicationsReceived: r.applicationsReceived,
        applicationsAccepted: r.applicationsAccepted,
        learnersRegistered: r.learnersRegistered,
        notes: r.notes,
      }),
      (d) =>
        typeof d.applicationsAccepted === "number" && typeof d.applicationsReceived === "number" && d.applicationsAccepted > d.applicationsReceived
          ? ["Accepted cannot exceed applications received"]
          : []
    ),
    assessments: build<AssessmentRecord>(
      "academy-assessments",
      "Assessments",
      [
        text("learner", "Learner", ["Learner name"], true),
        text("programme", "Programme", ["Programme name"], true),
        text("module", "Module", [], true),
        date("assessmentDate", "Assessment date"),
        { key: "result", label: "Result", values: config.assessmentResults, example: config.assessmentResults[0] },
        bool("moderated", "Moderated"),
        bool("reassessment", "Re-assessment"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        learner: str(d, "learner"),
        programme: str(d, "programme"),
        module: str(d, "module"),
        assessmentDate: str(d, "assessmentDate"),
        result: (d.result ?? "") as AssessmentRecord["result"],
        moderated: d.moderated === true,
        reassessment: d.reassessment === true,
        notes: str(d, "notes"),
      }),
      (r) => ({
        learner: r.learner,
        programme: r.programme,
        module: r.module,
        assessmentDate: r.assessmentDate,
        result: r.result,
        moderated: r.moderated ? "Yes" : "No",
        reassessment: r.reassessment ? "Yes" : "No",
        notes: r.notes,
      })
    ),
    certification: build<CertificationRecord>(
      "academy-certification",
      "Certification",
      [
        text("learner", "Learner", ["Learner name"], true),
        text("programme", "Programme", ["Programme name"], true),
        text("cohort", "Cohort", ["Intake"]),
        date("completionDate", "Completion date"),
        { key: "status", label: "Status", values: config.certificationStatuses, example: config.certificationStatuses[0] },
        date("certificateDate", "Certificate date"),
        bool("graduated", "Graduated"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        learner: str(d, "learner"),
        programme: str(d, "programme"),
        cohort: str(d, "cohort"),
        completionDate: str(d, "completionDate"),
        status: (d.status ?? "") as CertificationRecord["status"],
        certificateDate: str(d, "certificateDate"),
        graduated: d.graduated === true,
        notes: str(d, "notes"),
      }),
      (r) => ({
        learner: r.learner,
        programme: r.programme,
        cohort: r.cohort,
        completionDate: r.completionDate,
        status: r.status,
        certificateDate: r.certificateDate,
        graduated: r.graduated ? "Yes" : "No",
        notes: r.notes,
      }),
      (d) => (d.status === "Certified" && !d.certificateDate ? ["A certified learner needs a certificate date"] : [])
    ),
  };
}
