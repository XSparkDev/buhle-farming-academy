import { describe, expect, it } from "vitest";
import { buildCsvPreview, suggestCsvMapping, type CsvRegisterSpec } from "./csvRegister";
import { operationsCsvSpecs } from "./operationsCsv";
import { DEFAULT_OPERATIONS_CONFIG } from "./operationsSeed";

const specs = operationsCsvSpecs(DEFAULT_OPERATIONS_CONFIG);

function preview<T>(spec: CsvRegisterSpec<T>, header: string, rows: string[][]) {
  const headers = header.split(",");
  return buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields), () => "generated-id");
}

describe("Operations CSV registers", () => {
  it("gives an imported enrolment an id and creation timestamp and checks its course", () => {
    const result = preview(
      specs.enrolments,
      "Learner,Course,Cohort,Registration date,Status,New this period",
      [["Thabo", DEFAULT_OPERATIONS_CONFIG.programmes[0], "2026 Intake A", "2026-09-01", "Enrolled", "Yes"]]
    );

    expect(result.rejected).toHaveLength(0);
    expect(result.accepted[0].id).toBe("generated-id");
    expect(result.accepted[0].createdAt).toBeTruthy();
    expect(result.accepted[0].isNewThisPeriod).toBe(true);
  });

  it("rejects an attendance row where attended exceeds registered", () => {
    const result = preview(
      specs.attendance,
      "Course,Session date,Registered,Attended",
      [[DEFAULT_OPERATIONS_CONFIG.programmes[0], "2026-09-01", "10", "12"]]
    );

    expect(result.rejected[0].issues[0].message).toBe("Attended cannot exceed registered");
  });

  it("requires a disposal date on a disposed asset", () => {
    const result = preview(
      specs.assets,
      "Asset name,Asset tag,Category,Status",
      [["Laptop", "TAG-1", DEFAULT_OPERATIONS_CONFIG.assetCategories[0], "Disposed"]]
    );

    expect(result.rejected[0].issues[0].message).toBe("A disposed asset needs a disposal date");
  });
});
