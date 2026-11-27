/**
 * CSV column definitions for the seven Alumni tracer-study registers.
 *
 * A tracer study is a survey: every figure is a rate over the graduates who
 * answered. Row counts therefore matter, and duplicate loan references are
 * rejected because the same loan counted twice would understate arrears.
 * The vocabularies come from AlumniConfig and are never extended by a file.
 */
import type {
  AlumniConfig,
  BusinessRecord,
  EmploymentRecord,
  EngagementRecord,
  FarmRecord,
  LoanRecord,
  MarketRecord,
  ReferralRecord,
} from "../types/alumni";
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
  rules: (data: Record<string, unknown>) => string[] = () => [],
  duplicate: { key: (row: T) => string; field: string; message: string } | undefined = undefined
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
    duplicateKey: duplicate?.key,
    duplicateField: duplicate?.field,
    duplicateMessage: duplicate?.message,
  };
}

const str = (data: Record<string, unknown>, key: string) => String(data[key] ?? "");
const val = (data: Record<string, unknown>, key: string) => (data[key] as number | null) ?? null;

export function alumniCsvSpecs(config: AlumniConfig) {
  return {
    employment: build<EmploymentRecord>(
      "alumni-employment",
      "Employment outcomes",
      [
        text("graduateId", "Graduate ID", ["Learner ID"], true),
        { key: "status", label: "Status", required: true, values: config.employmentStatuses, example: config.employmentStatuses[0] },
        bool("verified", "Verified"),
        date("dateConfirmed", "Date confirmed"),
        text("employer", "Employer"),
        text("jobTitle", "Job title"),
        num("monthlyIncome", "Monthly income"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        graduateId: str(d, "graduateId"),
        status: d.status as EmploymentRecord["status"],
        verified: d.verified === true,
        dateConfirmed: str(d, "dateConfirmed"),
        employer: str(d, "employer"),
        jobTitle: str(d, "jobTitle"),
        monthlyIncome: val(d, "monthlyIncome"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        graduateId: r.graduateId,
        status: r.status,
        verified: r.verified ? "Yes" : "No",
        dateConfirmed: r.dateConfirmed,
        employer: r.employer,
        jobTitle: r.jobTitle,
        monthlyIncome: r.monthlyIncome,
        notes: r.notes,
      })
    ),
    business: build<BusinessRecord>(
      "alumni-business",
      "Businesses",
      [
        text("businessName", "Business name", ["Name"], true),
        text("graduateId", "Graduate ID", ["Learner ID"], true),
        { key: "sector", label: "Sector", values: config.businessSectors, example: config.businessSectors[0] },
        date("startDate", "Start date"),
        bool("stillTrading", "Still trading"),
        text("reasonClosed", "Reason closed"),
        num("monthlyRevenue", "Monthly revenue"),
        num("employees", "Employees"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        businessName: str(d, "businessName"),
        graduateId: str(d, "graduateId"),
        sector: (d.sector ?? "") as BusinessRecord["sector"],
        startDate: str(d, "startDate"),
        stillTrading: d.stillTrading === true,
        reasonClosed: str(d, "reasonClosed"),
        monthlyRevenue: val(d, "monthlyRevenue"),
        employees: val(d, "employees"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        businessName: r.businessName,
        graduateId: r.graduateId,
        sector: r.sector,
        startDate: r.startDate,
        stillTrading: r.stillTrading ? "Yes" : "No",
        reasonClosed: r.reasonClosed,
        monthlyRevenue: r.monthlyRevenue,
        employees: r.employees,
        notes: r.notes,
      }),
      (d) => (d.stillTrading === false && !d.reasonClosed ? ["A closed business needs a reason"] : [])
    ),
    farm: build<FarmRecord>(
      "alumni-farms",
      "Farms",
      [
        text("graduateId", "Graduate ID", ["Learner ID"], true),
        { key: "crop", label: "Crop", values: config.crops, example: config.crops[0] },
        num("areaHa", "Area (ha)"),
        num("totalHarvest", "Total harvest"),
        { key: "harvestUnit", label: "Harvest unit", values: config.massUnits, example: config.massUnits[0] },
        { key: "livestockCategory", label: "Livestock category", values: config.livestockCategories, example: config.livestockCategories[0] },
        num("livestockHead", "Livestock head"),
        num("labourCount", "Labour count"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        graduateId: str(d, "graduateId"),
        crop: (d.crop ?? "") as FarmRecord["crop"],
        areaHa: val(d, "areaHa"),
        totalHarvest: val(d, "totalHarvest"),
        harvestUnit: (d.harvestUnit ?? "") as FarmRecord["harvestUnit"],
        livestockCategory: (d.livestockCategory ?? "") as FarmRecord["livestockCategory"],
        livestockHead: val(d, "livestockHead"),
        labourCount: val(d, "labourCount"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        graduateId: r.graduateId,
        crop: r.crop,
        areaHa: r.areaHa,
        totalHarvest: r.totalHarvest,
        harvestUnit: r.harvestUnit,
        livestockCategory: r.livestockCategory,
        livestockHead: r.livestockHead,
        labourCount: r.labourCount,
        notes: r.notes,
      }),
      (d) =>
        typeof d.totalHarvest === "number" && !d.harvestUnit ? ["A harvest needs its unit"] : []
    ),
    loans: build<LoanRecord>(
      "alumni-loans",
      "Loans",
      [
        text("loanReference", "Loan reference", ["Reference"], true),
        text("borrower", "Borrower", ["Graduate"], true),
        num("principal", "Principal"),
        num("balanceOutstanding", "Balance outstanding"),
        num("instalmentAmount", "Instalment amount"),
        date("instalmentDueDate", "Instalment due date"),
        { key: "status", label: "Status", values: config.loanStatuses, example: config.loanStatuses[0] },
        num("arrearsMonths", "Arrears months"),
        date("lastPaymentDate", "Last payment date"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        loanReference: str(d, "loanReference"),
        borrower: str(d, "borrower"),
        principal: val(d, "principal"),
        balanceOutstanding: val(d, "balanceOutstanding"),
        instalmentAmount: val(d, "instalmentAmount"),
        instalmentDueDate: str(d, "instalmentDueDate"),
        status: (d.status ?? "") as LoanRecord["status"],
        arrearsMonths: val(d, "arrearsMonths"),
        lastPaymentDate: str(d, "lastPaymentDate"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        loanReference: r.loanReference,
        borrower: r.borrower,
        principal: r.principal,
        balanceOutstanding: r.balanceOutstanding,
        instalmentAmount: r.instalmentAmount,
        instalmentDueDate: r.instalmentDueDate,
        status: r.status,
        arrearsMonths: r.arrearsMonths,
        lastPaymentDate: r.lastPaymentDate,
        notes: r.notes,
      }),
      undefined,
      {
        key: (row) => row.loanReference.trim().toLowerCase(),
        field: "Loan reference",
        message: "Duplicate loan reference",
      }
    ),
    referrals: build<ReferralRecord>(
      "alumni-referrals",
      "Referrals",
      [
        text("referrerName", "Referrer", ["Alumnus"], true),
        text("referredPersonName", "Referred person", ["Referred"], true),
        text("programmeReferred", "Programme referred", ["Programme"]),
        date("dateReferred", "Date referred"),
        { key: "channel", label: "Channel", values: config.referralChannels, example: config.referralChannels[0] },
        { key: "outcome", label: "Outcome", values: config.referralOutcomes, example: config.referralOutcomes[0] },
        date("outcomeDate", "Outcome date"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        referrerName: str(d, "referrerName"),
        referredPersonName: str(d, "referredPersonName"),
        programmeReferred: str(d, "programmeReferred"),
        dateReferred: str(d, "dateReferred"),
        channel: (d.channel ?? "") as ReferralRecord["channel"],
        outcome: (d.outcome ?? "") as ReferralRecord["outcome"],
        outcomeDate: str(d, "outcomeDate"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        referrerName: r.referrerName,
        referredPersonName: r.referredPersonName,
        programmeReferred: r.programmeReferred,
        dateReferred: r.dateReferred,
        channel: r.channel,
        outcome: r.outcome,
        outcomeDate: r.outcomeDate,
        notes: r.notes,
      }),
      (d) => (d.outcome && !d.outcomeDate ? ["A referral outcome needs a date"] : [])
    ),
    markets: build<MarketRecord>(
      "alumni-markets",
      "Markets",
      [
        text("graduateId", "Graduate ID", ["Learner ID"], true),
        text("marketName", "Market name", ["Market", "Name"], true),
        { key: "marketType", label: "Market type", values: config.marketTypes, example: config.marketTypes[0] },
        text("productCategory", "Product category", ["Product"]),
        { key: "frequencyOfSale", label: "Frequency of sale", values: config.saleFrequencies, example: config.saleFrequencies[0] },
        num("averageMonthlyRevenue", "Average monthly revenue"),
        bool("hasFormalSpace", "Formal space"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        graduateId: str(d, "graduateId"),
        marketName: str(d, "marketName"),
        marketType: (d.marketType ?? "") as MarketRecord["marketType"],
        productCategory: str(d, "productCategory"),
        frequencyOfSale: (d.frequencyOfSale ?? "") as MarketRecord["frequencyOfSale"],
        averageMonthlyRevenue: val(d, "averageMonthlyRevenue"),
        hasFormalSpace: d.hasFormalSpace === true,
        notes: str(d, "notes"),
      }),
      (r) => ({
        graduateId: r.graduateId,
        marketName: r.marketName,
        marketType: r.marketType,
        productCategory: r.productCategory,
        frequencyOfSale: r.frequencyOfSale,
        averageMonthlyRevenue: r.averageMonthlyRevenue,
        hasFormalSpace: r.hasFormalSpace ? "Yes" : "No",
        notes: r.notes,
      })
    ),
    engagement: build<EngagementRecord>(
      "alumni-engagement",
      "Alumni engagement",
      [
        text("graduateId", "Graduate ID", ["Learner ID"], true),
        { key: "activity", label: "Activity", required: true, values: config.engagementActivities, example: config.engagementActivities[0] },
        date("activityDate", "Activity date"),
        num("hoursContributed", "Hours contributed"),
        num("othersReached", "Others reached"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        graduateId: str(d, "graduateId"),
        activity: d.activity as EngagementRecord["activity"],
        activityDate: str(d, "activityDate"),
        hoursContributed: val(d, "hoursContributed"),
        othersReached: val(d, "othersReached"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        graduateId: r.graduateId,
        activity: r.activity,
        activityDate: r.activityDate,
        hoursContributed: r.hoursContributed,
        othersReached: r.othersReached,
        notes: r.notes,
      })
    ),
  };
}
