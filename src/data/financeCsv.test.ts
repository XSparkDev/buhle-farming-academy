import { describe, expect, it } from "vitest";
import { buildCsvPreview, suggestCsvMapping } from "./csvRegister";
import {
  budgetCsvSpec,
  creditorCsvSpec,
  debtorCsvSpec,
  expenseCsvSpec,
  revenueCsvSpec,
} from "./financeCsv";
import { DEFAULT_FINANCE_CONFIG } from "./financeSeed";

describe("Finance CSV registers", () => {
  it("maps an approved revenue category to its id and gives the row a creation record", () => {
    const config = DEFAULT_FINANCE_CONFIG;
    const spec = revenueCsvSpec(config);
    const header = "Category,Description,Budget,Actual,Internal transfer";
    const category = config.revenueCategories[0].label;
    const rows = [[category, "Training", "R 10 000,50", "8000", "No"]];
    const preview = buildCsvPreview(
      spec,
      header.split(","),
      rows,
      suggestCsvMapping(header.split(","), spec.fields),
      () => "generated-id"
    );

    expect(preview.rejected).toHaveLength(0);
    expect(preview.accepted[0].id).toBe("generated-id");
    expect(preview.accepted[0].createdAt).toBeTruthy();
    expect(preview.accepted[0].categoryId).toBe(config.revenueCategories[0].id);
    expect(preview.accepted[0].budget).toBe(10000.5);
  });

  it("rejects an unapproved expense category with the approved list", () => {
    const spec = expenseCsvSpec(DEFAULT_FINANCE_CONFIG);
    const header = "Category,Description,Actual";
    const rows = [["Made-up category", "Consulting", "100"]];
    const preview = buildCsvPreview(spec, header.split(","), rows, suggestCsvMapping(header.split(","), spec.fields));

    expect(preview.rejected[0].issues[0].message).toMatch(/not an approved category/);
  });

  it("keeps the financial year on a budget line and validates its status", () => {
    const spec = budgetCsvSpec();
    const header = "Budget ID,Financial year,Budget line,Status,Approved budget";
    const rows = [
      ["B-1", "2026/27", "Training", "Approved", "50000"],
      ["B-2", "2026/27", "Training", "Unknown", "50000"],
    ];
    const preview = buildCsvPreview(spec, header.split(","), rows, suggestCsvMapping(header.split(","), spec.fields));

    expect(preview.accepted[0].financialYear).toBe("2026/27");
    expect(preview.rejected[0].issues[0].message).toMatch(/not an approved status/);
  });

  it("rejects an invoice due before it was issued", () => {
    const spec = debtorCsvSpec();
    const header = "Customer,Invoice number,Invoice date,Due date,Invoice amount";
    const rows = [["Green Farms", "INV-1", "2026-09-20", "2026-09-01", "1000"]];
    const preview = buildCsvPreview(spec, header.split(","), rows, suggestCsvMapping(header.split(","), spec.fields));

    expect(preview.rejected[0].issues[0].message).toBe("Due date is before the invoice date");
  });

  it("gives creditor rows the same defaults", () => {
    const spec = creditorCsvSpec();
    const header = "Supplier,Invoice number,Invoice date,Due date,Status";
    const rows = [["Supplier A", "INV-2", "2026-09-01", "2026-09-30", "Open"]];
    const preview = buildCsvPreview(
      spec,
      header.split(","),
      rows,
      suggestCsvMapping(header.split(","), spec.fields),
      () => "creditor-id"
    );

    expect(preview.accepted[0].id).toBe("creditor-id");
    expect(preview.accepted[0].createdAt).toBeTruthy();
    expect(preview.accepted[0].status).toBe("Open");
  });
});
