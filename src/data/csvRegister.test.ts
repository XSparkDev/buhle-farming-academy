import { describe, expect, it } from "vitest";
import {
  buildCsvPreview,
  exportCsv,
  parseCsvDate,
  parseCsvNumber,
  suggestCsvMapping,
  templateCsv,
} from "./csvRegister";
import { parseCsv } from "./csv";
import { websiteCsvSpec } from "./marketingCsv";

const HEADERS = ["Period", "Start date", "End date", "Sessions", "Unique visitors", "Enquiries from site", "Conversions"];
const ROW = ["2026-09", "2026-09-01", "2026-09-30", "3000", "2500", "40", "12"];

function preview(headers = HEADERS, rows: string[][] = [ROW], existing: unknown[] = []) {
  const spec = websiteCsvSpec();
  return buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields), () => "generated-id", existing as never);
}

describe("CSV coercion", () => {
  it("accepts both date formats and rejects impossible dates", () => {
    expect(parseCsvDate("2026-09-01")).toBe("2026-09-01");
    expect(parseCsvDate("2026/09/01")).toBe("2026-09-01");
    expect(parseCsvDate("2026-02-30")).toBeNull();
    expect(parseCsvDate("01/09/2026")).toBeNull();
  });

  it("reads South African money and plain numbers", () => {
    expect(parseCsvNumber("R 1 200,50")).toBe(1200.5);
    expect(parseCsvNumber("1200.50")).toBe(1200.5);
    expect(parseCsvNumber("1,200.50")).toBe(1200.5);
    expect(parseCsvNumber("R1200")).toBe(1200);
    expect(parseCsvNumber("")).toBeNull();
  });

  it("suggests a mapping from header aliases", () => {
    const spec = websiteCsvSpec();
    const mapping = suggestCsvMapping(["Month", "Visitors", "Enquiries", "Landing page"], spec.fields);
    expect(mapping.period).toBe("Month");
    expect(mapping.uniqueVisitors).toBe("Visitors");
    expect(mapping.enquiriesFromSite).toBe("Enquiries");
    expect(mapping.topLandingPage).toBe("Landing page");
  });

  it("builds a template with a header row and one example row", () => {
    const rows = parseCsv(templateCsv(websiteCsvSpec()));
    expect(rows[0][0]).toBe("Period");
    expect(rows).toHaveLength(2);
    expect(rows[1][0]).toBe("2026-09");
  });
});

describe("Website Activity CSV import", () => {
  it("accepts a valid period and gives it an id and creation time", () => {
    const result = preview();
    expect(result.rejected).toHaveLength(0);
    expect(result.accepted[0].id).toBe("generated-id");
    expect(result.accepted[0].createdAt).toBeTruthy();
    expect(result.accepted[0].sessions).toBe(3000);
  });

  it("rejects unique visitors above sessions with the submission reason", () => {
    const result = preview(HEADERS, [["2026-09", "2026-09-01", "2026-09-30", "100", "200", "40", "12"]]);
    expect(result.rejected[0].issues.some((issue) => issue.message.includes("at least one session"))).toBe(true);
  });

  it("rejects an end date before the start date", () => {
    const result = preview(HEADERS, [["2026-09", "2026-09-30", "2026-09-01", "3000", "2500", "40", "12"]]);
    expect(result.rejected[0].issues.some((issue) => issue.message.includes("before the start date"))).toBe(true);
  });

  it("rejects a missing required figure", () => {
    const result = preview(HEADERS, [["2026-09", "2026-09-01", "2026-09-30", "", "2500", "40", "12"]]);
    expect(result.rejected[0].issues.length).toBeGreaterThan(0);
  });

  it("round-trips a period through export", () => {
    const spec = websiteCsvSpec();
    const exported = parseCsv(exportCsv(spec, preview().accepted));
    expect(exported[0]).toContain("Top landing page");
    expect(exported[1][0]).toBe("2026-09");
    expect(exported[1][3]).toBe("3000");
  });
});
