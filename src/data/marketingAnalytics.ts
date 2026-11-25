// Demo-only analytics adapter for the Website Activity register.
//
// There is no backend and no Google Analytics client in this prototype. This
// module returns a deterministic row for a reporting period so a manager can
// see what a future analytics integration would fill in. The row is shaped
// exactly like a hand-typed WebsiteActivityRecord and passes validateWebsite(),
// because it has to survive the same submission gate as typed data.
//
// The figures are invented demonstration numbers, not Buhle performance. Keep
// the adapter pure: the same period always produces the same row.
import type { WebsiteActivityRecord } from "../types/marketing";
import { blankWebsiteActivityRecord } from "./marketingSeed";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function periodParts(period: string): { year: number; month: number } {
  const trimmed = period.trim();
  const iso = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (iso) {
    const month = Number(iso[2]);
    if (month >= 1 && month <= 12) return { year: Number(iso[1]), month };
  }
  const label = /^([A-Za-z]+)\s+(\d{4})$/.exec(trimmed);
  if (label) {
    const prefix = label[1].slice(0, 3).toLowerCase();
    const month = MONTHS.findIndex((name) => name.toLowerCase().startsWith(prefix));
    if (month >= 0) return { year: Number(label[2]), month: month + 1 };
  }
  // An unrecognised label falls back to the demo cycle rather than inventing
  // dates the submission gate could not place in the reporting window.
  return { year: 2026, month: 9 };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A deterministic mock analytics snapshot for one reporting period. */
export function mockAnalyticsSnapshot(period: string): WebsiteActivityRecord[] {
  const { year, month } = periodParts(period);
  const startDate = `${year}-${pad(month)}-01`;
  const endDate = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const sessions = 3000 + month * 100;
  const uniqueVisitors = sessions - 400 - month * 10;
  const enquiriesFromSite = 30 + month * 2;
  const conversions = 10 + month;

  return [
    {
      ...blankWebsiteActivityRecord(),
      id: `analytics-${year}-${pad(month)}-1`,
      period,
      startDate,
      endDate,
      sessions,
      uniqueVisitors,
      enquiriesFromSite,
      conversions,
      topLandingPage: "Training",
      notes: "Demo analytics snapshot - real Google Analytics will be connected later.",
    },
  ];
}
