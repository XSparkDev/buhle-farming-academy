import { describe, expect, it } from "vitest";
import { buildCsvPreview, suggestCsvMapping } from "./csvRegister";
import { newHireCsvSpec, trainingCsvSpec, vacancyCsvSpec } from "./hrCsv";

function preview<T>(spec: import("./csvRegister").CsvRegisterSpec<T>, header: string, rows: string[][]) {
  const headers = header.split(",");
  return buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields), () => "generated-id");
}

describe("HR CSV registers", () => {
  it("gives an imported new employee an id and a creation timestamp", () => {
    const spec = newHireCsvSpec();
    const result = preview(
      spec,
      "Employee code,Department,Position,Start date,Employment type",
      [["EMP-1", "Human Resources", "HR Officer", "2026-09-01", "Permanent"]]
    );

    expect(result.rejected).toHaveLength(0);
    expect(result.accepted[0].id).toBe("generated-id");
    expect(result.accepted[0].createdAt).toBeTruthy();
  });

  it("refuses a training row where more people completed than enrolled", () => {
    const spec = trainingCsvSpec();
    const result = preview(
      spec,
      "Programme,Enrolled,Completed,Start date,Status",
      [["First aid", "10", "12", "2026-09-01", "Completed"]]
    );

    expect(result.rejected[0].issues[0].message).toBe("Completed cannot exceed enrolled");
  });

  it("keeps the approved vacancy statuses and pipeline counts", () => {
    const spec = vacancyCsvSpec();
    const result = preview(
      spec,
      "Vacancy ID,Position,Department,Date opened,Status,Priority,Applications received",
      [["V-1", "HR Officer", "Human Resources", "2026-09-01", "Shortlisting", "High", "25"]]
    );

    expect(result.rejected).toHaveLength(0);
    expect(result.accepted[0].status).toBe("Shortlisting");
    expect(result.accepted[0].applicationsReceived).toBe(25);
    expect(result.accepted[0].createdAt).toBeTruthy();
  });
});
