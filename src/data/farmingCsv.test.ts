import { describe, expect, it } from "vitest";
import { buildCsvPreview, suggestCsvMapping, type CsvRegisterSpec } from "./csvRegister";
import { farmingCsvSpecs } from "./farmingCsv";
import { DEFAULT_FARMING_CONFIG } from "./farmingSeed";

const specs = farmingCsvSpecs(DEFAULT_FARMING_CONFIG);

function preview<T>(spec: CsvRegisterSpec<T>, header: string, rows: string[][]) {
  const headers = header.split(",");
  return buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields), () => "generated-id");
}

describe("Farmer Support CSV registers", () => {
  it("gives an imported crop row an id, creation time and approved crop", () => {
    const result = preview(
      specs.production,
      "Crop,Plot,Area (ha),Planting date,Yield quantity,Yield unit",
      [[DEFAULT_FARMING_CONFIG.crops[0], DEFAULT_FARMING_CONFIG.plots[0], "2,5", "2026-09-01", "1200", "kg"]]
    );

    expect(result.rejected).toHaveLength(0);
    expect(result.accepted[0].id).toBe("generated-id");
    expect(result.accepted[0].createdAt).toBeTruthy();
    expect(result.accepted[0].areaHa).toBe(2.5);
  });

  it("refuses a yield with no unit", () => {
    const result = preview(
      specs.production,
      "Crop,Yield quantity",
      [[DEFAULT_FARMING_CONFIG.crops[0], "1200"]]
    );

    expect(result.rejected[0].issues[0].message).toBe("A yield needs its unit");
  });

  it("rejects an unapproved livestock category with the approved list", () => {
    const result = preview(
      specs.livestock,
      "Category,Count date,Head count",
      [["Dragons", "2026-09-01", "10"]]
    );

    expect(result.rejected[0].issues[0].message).toMatch(/not an approved category/);
  });
});
