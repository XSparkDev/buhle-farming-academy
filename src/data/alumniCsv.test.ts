import { describe, expect, it } from "vitest";
import { buildCsvPreview, suggestCsvMapping, type CsvRegisterSpec } from "./csvRegister";
import { alumniCsvSpecs } from "./alumniCsv";
import { DEFAULT_ALUMNI_CONFIG } from "./alumniSeed";

const specs = alumniCsvSpecs(DEFAULT_ALUMNI_CONFIG);

function preview<T>(spec: CsvRegisterSpec<T>, header: string, rows: string[][], existing: T[] = []) {
  const headers = header.split(",");
  return buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields), () => "generated-id", existing);
}

describe("Alumni CSV registers", () => {
  it("gives an imported employment row an id, creation time and verified flag", () => {
    const result = preview(
      specs.employment,
      "Graduate ID,Status,Verified,Date confirmed",
      [["G-1", DEFAULT_ALUMNI_CONFIG.employmentStatuses[0], "Yes", "2026-09-01"]]
    );

    expect(result.rejected).toHaveLength(0);
    expect(result.accepted[0].id).toBe("generated-id");
    expect(result.accepted[0].createdAt).toBeTruthy();
    expect(result.accepted[0].verified).toBe(true);
  });

  it("refuses a harvest with no unit", () => {
    const result = preview(
      specs.farm,
      "Graduate ID,Total harvest",
      [["G-1", "500"]]
    );

    expect(result.rejected[0].issues[0].message).toBe("A harvest needs its unit");
  });

  it("rejects a duplicate loan reference within a file and against saved rows", () => {
    const header = "Loan reference,Borrower,Principal,Status";
    const rows = [
      ["LN-1", "Thabo", "5000", DEFAULT_ALUMNI_CONFIG.loanStatuses[0]],
      ["ln-1", "Thabo", "5000", DEFAULT_ALUMNI_CONFIG.loanStatuses[0]],
    ];
    const headers = header.split(",");
    const mapping = suggestCsvMapping(headers, specs.loans.fields);
    const result = buildCsvPreview(specs.loans, headers, rows, mapping, () => "generated-id");

    expect(result.accepted).toHaveLength(1);
    expect(result.rejected[0].issues[0].message).toBe("Duplicate loan reference");

    const saved = buildCsvPreview(specs.loans, headers, [rows[0]], mapping, () => "first-id").accepted;
    const againstSaved = buildCsvPreview(specs.loans, headers, [rows[1]], mapping, () => "generated-id", saved);
    expect(againstSaved.rejected[0].issues[0].message).toBe("Duplicate loan reference");
  });
});
