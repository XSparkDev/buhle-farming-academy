/**
 * CSV column definitions for the HR registers.
 *
 * Attendance, leave and performance are single figures per period rather than
 * lists, so they have no CSV register here. New employees, exits, training
 * programmes, skills gaps and vacancies are repeating registers and share the
 * same import wizard, template and export as the other departments.
 */
import type {
  ExitRecord,
  NewHire,
  SkillsGap,
  TrainingProgramme,
  Vacancy,
} from "../types/hr";
import type { Department } from "../types";
import { coerceCsvRow, type CsvRegisterSpec } from "./csvRegister";

const DEPARTMENTS: Department[] = [
  "Executive",
  "Finance",
  "Operations",
  "Commercial Farming",
  "Human Resources",
  "Marketing",
  "Academy",
  "Alumni",
  "Business Development",
];
const EMPLOYMENT_TYPES = ["Permanent", "Contract", "Part-time", "Intern", "Learner"] as const;
const EXIT_REASONS = ["Resignation", "Dismissal", "Retirement", "Contract Ended", "Other"] as const;
const TRAINING_STATUSES = ["Planned", "In Progress", "Completed", "Cancelled"] as const;
const PRIORITIES = ["Low", "Medium", "High", "Critical"] as const;
const VACANCY_STATUSES = ["Open", "Shortlisting", "Interviewing", "Offer Out", "Filled", "Closed"] as const;

const date = (key: string, label: string, aliases: string[] = []) => ({
  key,
  label,
  aliases,
  required: true,
  type: "date" as const,
  example: "2026-09-01",
});
const num = (key: string, label: string, aliases: string[] = []) => ({
  key,
  label,
  aliases,
  type: "number" as const,
});

export function newHireCsvSpec(): CsvRegisterSpec<NewHire> {
  const fields = [
    { key: "employeeCode", label: "Employee code", aliases: ["Code"], required: true },
    { key: "department", label: "Department", required: true, values: DEPARTMENTS },
    { key: "position", label: "Position", required: true },
    date("startDate", "Start date", ["Date"]),
    { key: "employmentType", label: "Employment type", values: EMPLOYMENT_TYPES, example: "Permanent" },
  ];
  return {
    id: "hr-new-hires",
    label: "New employees",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          employeeCode: String(data.employeeCode ?? ""),
          department: data.department as Department,
          position: String(data.position ?? ""),
          startDate: String(data.startDate ?? ""),
          employmentType: (data.employmentType ?? "Permanent") as NewHire["employmentType"],
        },
      };
    },
    serialise(record) {
      return {
        employeeCode: record.employeeCode,
        department: record.department,
        position: record.position,
        startDate: record.startDate,
        employmentType: record.employmentType,
      };
    },
  };
}

export function exitCsvSpec(): CsvRegisterSpec<ExitRecord> {
  const fields = [
    { key: "employeeCode", label: "Employee code", aliases: ["Code"], required: true },
    { key: "department", label: "Department", required: true, values: DEPARTMENTS },
    { key: "position", label: "Position", required: true },
    date("exitDate", "Exit date", ["Date"]),
    { key: "reason", label: "Reason", required: true, values: EXIT_REASONS, example: "Resignation" },
    { key: "exitInterviewCompleted", label: "Exit interview completed", type: "boolean" as const, example: "No" },
  ];
  return {
    id: "hr-exits",
    label: "Employee exits",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          employeeCode: String(data.employeeCode ?? ""),
          department: data.department as Department,
          position: String(data.position ?? ""),
          exitDate: String(data.exitDate ?? ""),
          reason: data.reason as ExitRecord["reason"],
          exitInterviewCompleted: data.exitInterviewCompleted === true,
        },
      };
    },
    serialise(record) {
      return {
        employeeCode: record.employeeCode,
        department: record.department,
        position: record.position,
        exitDate: record.exitDate,
        reason: record.reason,
        exitInterviewCompleted: record.exitInterviewCompleted ? "Yes" : "No",
      };
    },
  };
}

export function trainingCsvSpec(): CsvRegisterSpec<TrainingProgramme> {
  const fields = [
    { key: "programme", label: "Programme", required: true },
    { key: "provider", label: "Provider" },
    num("enrolled", "Enrolled"),
    num("completed", "Completed"),
    date("startDate", "Start date"),
    { key: "completionDate", label: "Completion date", type: "date" as const },
    { key: "status", label: "Status", values: TRAINING_STATUSES, example: "Planned" },
  ];
  return {
    id: "hr-training",
    label: "Training programmes",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      if (data.completed !== null && data.enrolled !== null && Number(data.completed) > Number(data.enrolled)) {
        issues.push({ field: "Completed", message: "Completed cannot exceed enrolled" });
      }
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          programme: String(data.programme ?? ""),
          provider: String(data.provider ?? ""),
          enrolled: (data.enrolled as number | null) ?? null,
          completed: (data.completed as number | null) ?? null,
          startDate: String(data.startDate ?? ""),
          completionDate: String(data.completionDate ?? ""),
          status: ((data.status || "Planned") as TrainingProgramme["status"]),
        },
      };
    },
    serialise(record) {
      return {
        programme: record.programme,
        provider: record.provider,
        enrolled: record.enrolled,
        completed: record.completed,
        startDate: record.startDate,
        completionDate: record.completionDate,
        status: record.status,
      };
    },
  };
}

export function skillsGapCsvSpec(): CsvRegisterSpec<SkillsGap> {
  const fields = [
    { key: "department", label: "Department", required: true, values: DEPARTMENTS },
    { key: "role", label: "Role", required: true },
    { key: "requiredSkill", label: "Required skill", aliases: ["Skill"], required: true },
    { key: "currentLevel", label: "Current level" },
    { key: "requiredLevel", label: "Required level" },
    { key: "priority", label: "Priority", values: PRIORITIES, example: "High" },
    { key: "developmentAction", label: "Development action" },
    { key: "owner", label: "Owner" },
    { key: "targetDate", label: "Target date", type: "date" as const },
  ];
  return {
    id: "hr-skills-gaps",
    label: "Skills gaps",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          department: data.department as Department,
          role: String(data.role ?? ""),
          requiredSkill: String(data.requiredSkill ?? ""),
          currentLevel: String(data.currentLevel ?? ""),
          requiredLevel: String(data.requiredLevel ?? ""),
          priority: ((data.priority || "Medium") as SkillsGap["priority"]),
          developmentAction: String(data.developmentAction ?? ""),
          owner: String(data.owner ?? ""),
          targetDate: String(data.targetDate ?? ""),
        },
      };
    },
    serialise(record) {
      return {
        department: record.department,
        role: record.role,
        requiredSkill: record.requiredSkill,
        currentLevel: record.currentLevel,
        requiredLevel: record.requiredLevel,
        priority: record.priority,
        developmentAction: record.developmentAction,
        owner: record.owner,
        targetDate: record.targetDate,
      };
    },
  };
}

export function vacancyCsvSpec(): CsvRegisterSpec<Vacancy> {
  const fields = [
    { key: "vacancyId", label: "Vacancy ID", aliases: ["Reference"], required: true },
    { key: "position", label: "Position", required: true },
    { key: "department", label: "Department", required: true, values: DEPARTMENTS },
    { key: "location", label: "Location" },
    { key: "hiringManager", label: "Hiring manager" },
    date("dateOpened", "Date opened"),
    { key: "requiredStartDate", label: "Required start date", type: "date" as const },
    { key: "employmentType", label: "Employment type", values: EMPLOYMENT_TYPES, example: "Permanent" },
    { key: "status", label: "Status", values: VACANCY_STATUSES, example: "Open" },
    { key: "priority", label: "Priority", values: PRIORITIES, example: "High" },
    { key: "reasonForVacancy", label: "Reason for vacancy" },
    num("budgetedSalary", "Budgeted salary"),
    num("applicationsReceived", "Applications received"),
    num("candidatesShortlisted", "Candidates shortlisted"),
    num("interviewsConducted", "Interviews conducted"),
    num("offersMade", "Offers made"),
    num("offersAccepted", "Offers accepted"),
    num("offersDeclined", "Offers declined"),
    { key: "shortlistingDate", label: "Shortlisting date", type: "date" as const },
    { key: "interviewDate", label: "Interview date", type: "date" as const },
    { key: "offerDate", label: "Offer date", type: "date" as const },
    { key: "acceptanceDate", label: "Acceptance date", type: "date" as const },
    { key: "filledDate", label: "Filled date", type: "date" as const },
    num("recruitmentCost", "Recruitment cost"),
    num("hiringRelatedCosts", "Hiring related costs"),
  ];
  return {
    id: "hr-vacancies",
    label: "Vacancies",
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      if (issues.length) return { issues };
      const text = (key: string) => String(data[key] ?? "");
      const number = (key: string) => (data[key] as number | null) ?? null;
      return {
        record: {
          id: makeId(),
          createdAt: new Date().toISOString(),
          vacancyId: text("vacancyId"),
          position: text("position"),
          department: data.department as Department,
          location: text("location"),
          hiringManager: text("hiringManager"),
          dateOpened: text("dateOpened"),
          requiredStartDate: text("requiredStartDate"),
          employmentType: (data.employmentType ?? "Permanent") as Vacancy["employmentType"],
          status: ((data.status || "Open") as Vacancy["status"]),
          priority: ((data.priority || "Medium") as Vacancy["priority"]),
          reasonForVacancy: text("reasonForVacancy"),
          budgetedSalary: number("budgetedSalary"),
          applicationsReceived: number("applicationsReceived"),
          candidatesShortlisted: number("candidatesShortlisted"),
          interviewsConducted: number("interviewsConducted"),
          offersMade: number("offersMade"),
          offersAccepted: number("offersAccepted"),
          offersDeclined: number("offersDeclined"),
          shortlistingDate: text("shortlistingDate"),
          interviewDate: text("interviewDate"),
          offerDate: text("offerDate"),
          acceptanceDate: text("acceptanceDate"),
          filledDate: text("filledDate"),
          recruitmentCost: number("recruitmentCost"),
          hiringRelatedCosts: number("hiringRelatedCosts"),
        },
      };
    },
    serialise(record) {
      return {
        vacancyId: record.vacancyId,
        position: record.position,
        department: record.department,
        location: record.location,
        hiringManager: record.hiringManager,
        dateOpened: record.dateOpened,
        requiredStartDate: record.requiredStartDate,
        employmentType: record.employmentType,
        status: record.status,
        priority: record.priority,
        reasonForVacancy: record.reasonForVacancy,
        budgetedSalary: record.budgetedSalary,
        applicationsReceived: record.applicationsReceived,
        candidatesShortlisted: record.candidatesShortlisted,
        interviewsConducted: record.interviewsConducted,
        offersMade: record.offersMade,
        offersAccepted: record.offersAccepted,
        offersDeclined: record.offersDeclined,
        shortlistingDate: record.shortlistingDate,
        interviewDate: record.interviewDate,
        offerDate: record.offerDate,
        acceptanceDate: record.acceptanceDate,
        filledDate: record.filledDate,
        recruitmentCost: record.recruitmentCost,
        hiringRelatedCosts: record.hiringRelatedCosts,
      };
    },
  };
}
