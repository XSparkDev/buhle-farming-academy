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
import { DEFAULT_BD_CONFIG } from "./businessDevelopmentSeed";
import { DEFAULT_MARKETING_CONFIG } from "./marketingSeed";
import { campaignCsvSpec, enquiryCsvSpec, websiteCsvSpec } from "./marketingCsv";
import { leadCsvSpec, proposalCsvSpec } from "./businessDevelopmentCsv";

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

  it("suggests a mapping from header aliases, never extending vocabularies", () => {
    const spec = enquiryCsvSpec(DEFAULT_MARKETING_CONFIG);
    const mapping = suggestCsvMapping(
      ["First Name", "Mobile", "Source", "Date", "Programme", "Status"],
      spec.fields
    );
    expect(mapping.firstName).toBe("First Name");
    expect(mapping.cell).toBe("Mobile");
    expect(mapping.channel).toBe("Source");
    expect(mapping.dateReceived).toBe("Date");
  });

  it("builds a template with a header row and one example row", () => {
    const spec = campaignCsvSpec(DEFAULT_MARKETING_CONFIG);
    const rows = parseCsv(templateCsv(spec));
    expect(rows[0][0]).toBe("Campaign name");
    expect(rows).toHaveLength(2);
    expect(rows[1][0]).toBe("Spring open day");
  });
});

describe("Marketing register CSV", () => {
  it("accepts an enquiry, normalises the cell and rejects an unknown channel with a reason", () => {
    const spec = enquiryCsvSpec(DEFAULT_MARKETING_CONFIG);
    const headers = ["First name", "Cell", "Channel", "Date received", "Programme interest", "Status", "Province", "Contact verified"];
    const rows = [
      ["Thabo", "082 123 4567", "Website form", "2026/09/01", "Learnership", "New", "Gauteng", "Yes"],
      ["Nomsa", "0831234567", "Carrier pigeon", "2026-09-02", "Internship", "New", "Limpopo", "No"],
    ];
    const mapping = suggestCsvMapping(headers, spec.fields);
    const preview = buildCsvPreview(spec, headers, rows, mapping, () => "id-1");

    expect(preview.accepted).toHaveLength(1);
    expect(preview.accepted[0].cell).toBe("+27821234567");
    expect(preview.accepted[0].dateReceived).toBe("2026-09-01");
    expect(preview.rejected).toHaveLength(1);
    expect(preview.rejected[0].rowNumber).toBe(3);
    expect(preview.rejected[0].issues[0].message).toContain("not an approved channel");
  });

  it("rejects an enrolled enquiry with unverified contact details", () => {
    const spec = enquiryCsvSpec(DEFAULT_MARKETING_CONFIG);
    const headers = ["Channel", "Date received", "Programme interest", "Status", "Outcome", "Outcome date", "Contact verified"];
    const rows = [["Phone", "2026-09-01", "Learnership", "Closed", "Enrolled", "2026-09-10", "No"]];
    const preview = buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields));
    expect(preview.accepted).toHaveLength(0);
    expect(preview.rejected[0].issues.some((i) => i.field === "Contact verified")).toBe(true);
  });

  it("round-trips a campaign through export", () => {
    const spec = campaignCsvSpec(DEFAULT_MARKETING_CONFIG);
    const headers = ["Campaign name", "Channel", "Status", "Start date", "End date", "Budget", "Spend", "Reach", "Reach target"];
    const rows = [["Spring open day", "Digital", "Completed", "2026-09-01", "2026-09-30", "5000", "4200", "250", "500"]];
    const preview = buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields));
    expect(preview.accepted).toHaveLength(1);

    const exported = parseCsv(exportCsv(spec, preview.accepted));
    expect(exported[0]).toContain("Reach target");
    expect(exported[1][0]).toBe("Spring open day");
    expect(exported[1][8]).toBe("500");
  });

  it("rejects a website row whose unique visitors exceed sessions", () => {
    const spec = websiteCsvSpec();
    const headers = ["Period", "Start date", "End date", "Sessions", "Unique visitors", "Enquiries from site", "Conversions"];
    const rows = [["2026-09", "2026-09-01", "2026-09-30", "100", "200", "40", "12"]];
    const preview = buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields));
    expect(preview.rejected[0].issues[0].message).toContain("cannot exceed sessions");
  });

  it("gives imported rows an id, a createdAt and the default status", () => {
    const spec = enquiryCsvSpec(DEFAULT_MARKETING_CONFIG);
    const headers = ["First name", "Cell", "Channel", "Date received", "Programme interest"];
    const rows = [["Thabo", "0821234567", "Website form", "2026-09-01", "Learnership"]];
    const preview = buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields), () => "generated-id");
    expect(preview.accepted[0].id).toBe("generated-id");
    expect(preview.accepted[0].createdAt).toBeTruthy();
    expect(preview.accepted[0].status).toBe("New");
  });

  it("rejects a duplicate cell number, including against rows already in the register", () => {
    const spec = enquiryCsvSpec(DEFAULT_MARKETING_CONFIG);
    const headers = ["First name", "Cell", "Channel", "Date received", "Programme interest"];
    const mapping = suggestCsvMapping(headers, spec.fields);
    const existing = [
      {
        ...spec.parse(
          {
            firstName: "Existing",
            cell: "0821234567",
            channel: "Phone",
            dateReceived: "2026-09-01",
            programmeInterest: "Learnership",
          },
          () => "existing-id"
        ).record!,
      },
    ];
    const rows = [
      ["Thabo", "082 123 4567", "Website form", "2026-09-02", "Learnership"],
      ["Nomsa", "0831234567", "Website form", "2026-09-02", "Learnership"],
    ];
    const preview = buildCsvPreview(spec, headers, rows, mapping, undefined, existing);
    expect(preview.accepted).toHaveLength(1);
    expect(preview.accepted[0].cell).toBe("+27831234567");
    expect(preview.rejected[0].issues[0].message).toBe("Duplicate cell number");
  });
});

describe("Business Development register CSV", () => {
  it("reads a lead with money and rejects an unapproved source", () => {
    const spec = leadCsvSpec(DEFAULT_BD_CONFIG);
    const headers = ["Date received", "Organisation", "Source", "Status", "Estimated value"];
    const rows = [
      ["2026-09-01", "Agri SA", "Referral", "New", "R 50 000,00"],
      ["2026-09-02", "Other Co", "Carrier pigeon", "New", "1000"],
    ];
    const preview = buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields));
    expect(preview.accepted).toHaveLength(1);
    expect(preview.accepted[0].estimatedValue).toBe(50000);
    expect(preview.rejected[0].issues[0].message).toContain("not an approved source");
  });

  it("derives the won flag from proposal status and rejects a negative value", () => {
    const spec = proposalCsvSpec(DEFAULT_BD_CONFIG);
    const headers = ["Client", "Date submitted", "Proposal value", "Status"];
    const rows = [
      ["Agri SA", "2026-09-01", "100000", "Won"],
      ["Other Co", "2026-09-02", "-5", "Draft"],
    ];
    const preview = buildCsvPreview(spec, headers, rows, suggestCsvMapping(headers, spec.fields));
    expect(preview.accepted[0].won).toBe(true);
    expect(preview.rejected[0].issues.some((i) => i.field === "Proposal value")).toBe(true);
  });
});
