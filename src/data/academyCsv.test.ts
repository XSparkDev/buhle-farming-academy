import { describe, expect, it } from "vitest";
import { buildCsvPreview, suggestCsvMapping, type CsvRegisterSpec } from "./csvRegister";
import { academyCsvSpecs } from "./academyCsv";
import { DEFAULT_ACADEMY_CONFIG } from "./academySeed";

const specs = academyCsvSpecs(DEFAULT_ACADEMY_CONFIG);

function preview<T>(spec: CsvRegisterSpec<T>, header: string, rows: string[][]) {
  const headers = header.split(",");
  return buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields), () => "generated-id");
}

describe("Academy CSV registers", () => {
  it("gives an imported programme an id and creation time and keeps its NQF level", () => {
    const result = preview(
      specs.programmes,
      "Programme name,NQF level,Accreditation status,Status",
      [["Plant Production", "4", DEFAULT_ACADEMY_CONFIG.accreditationStatuses[0], DEFAULT_ACADEMY_CONFIG.programmeStatuses[0]]]
    );

    expect(result.rejected).toHaveLength(0);
    expect(result.accepted[0].id).toBe("generated-id");
    expect(result.accepted[0].createdAt).toBeTruthy();
    expect(result.accepted[0].nqfLevel).toBe(4);
  });

  it("refuses more acceptances than applications", () => {
    const result = preview(
      specs.intakes,
      "Programme,Intake,Capacity,Applications received,Applications accepted",
      [["Plant Production", "2026 Intake A", "20", "10", "12"]]
    );

    expect(result.rejected[0].issues[0].message).toBe("Accepted cannot exceed applications received");
  });

  it("requires a certificate date once a learner is certified", () => {
    const statuses = DEFAULT_ACADEMY_CONFIG.certificationStatuses;
    const certified = statuses.find((s) => s.toLowerCase().includes("certified")) ?? statuses[0];
    const result = preview(
      specs.certification,
      "Learner,Programme,Status",
      [["Thabo", "Plant Production", certified]]
    );

    expect(result.rejected[0].issues[0].message).toBe("A certified learner needs a certificate date");
  });
});
