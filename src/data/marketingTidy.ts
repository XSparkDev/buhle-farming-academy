/**
 * Slips with only one sensible correction are fixed when a record is saved,
 * and the person is told what changed. Anything that needs judgement is left as
 * typed and raised as a note instead.
 */
import type { CampaignRecord, EnquiryRecord, PartnershipRecord } from "../types/marketing";
import { localDate } from "./businessDevelopmentEngine";

export interface Tidied<T> {
  record: T;
  /** What was changed, in words. Empty when nothing was. */
  fixes: string[];
}

function swapDates<T extends { startDate: string; endDate: string }>(record: T, fixes: string[]): T {
  if (!record.startDate || !record.endDate || record.endDate >= record.startDate) return record;
  fixes.push("The start and end dates were the wrong way round, so they were swapped.");
  return { ...record, startDate: record.endDate, endDate: record.startDate };
}

function positive<T>(record: T, keys: (keyof T)[], fixes: string[]): T {
  let next = record;
  for (const key of keys) {
    const value = next[key];
    if (typeof value === "number" && value < 0) next = { ...next, [key]: Math.abs(value) };
  }
  if (next !== record) fixes.push("A minus sign was removed from a number.");
  return next;
}

export function tidyEnquiry(input: EnquiryRecord, today: Date = new Date()): Tidied<EnquiryRecord> {
  const fixes: string[] = [];
  let record = input;
  if (record.outcome && !record.outcomeDate) {
    const now = localDate(today);
    record = { ...record, outcomeDate: now < record.dateReceived ? record.dateReceived : now };
    fixes.push("The outcome had no date, so one was filled in.");
  }
  if (record.outcomeDate && record.dateReceived && record.outcomeDate < record.dateReceived) {
    record = { ...record, outcomeDate: record.dateReceived };
    fixes.push("The outcome date was before the enquiry arrived, so it now matches the date received.");
  }
  return { record, fixes };
}

export function tidyCampaign(input: CampaignRecord): Tidied<CampaignRecord> {
  const fixes: string[] = [];
  let record = swapDates(input, fixes);
  record = positive(
    record,
    ["budget", "spend", "reach", "reachTarget", "impressions", "clicks", "videoViews", "followersGained", "likes", "comments", "shares"],
    fixes
  );
  if (record.reachTarget === 0) {
    record = { ...record, reachTarget: null };
    fixes.push("A reach target of 0 was cleared.");
  }
  return { record, fixes };
}

export function tidyPartnership(input: PartnershipRecord): Tidied<PartnershipRecord> {
  const fixes: string[] = [];
  return { record: positive(swapDates(input, fixes), ["value"], fixes), fixes };
}
