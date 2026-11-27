import { describe, expect, it } from "vitest";
import { csvTemplate, parseCsv, toCsv } from "./csv";

describe("CSV helpers", () => {
  it("round-trips quoted commas, quotes and newlines", () => {
    const rows = [["Name", "Note"], ["Smith, Jane", 'Said "yes"\nand left']];
    expect(parseCsv(toCsv(rows))).toEqual([["Name", "Note"], ["Smith, Jane", 'Said "yes"\nand left']]);
  });

  it("detects semicolon delimiters and strips a BOM", () => {
    expect(parseCsv("\uFEFFName;Channel\nA;B")).toEqual([["Name", "Channel"], ["A", "B"]]);
  });

  it("handles a BOM, semicolons and quoted fields together", () => {
    expect(parseCsv('\uFEFF"First name";"Note"\n"Zamo";"Said ""hello""; then left"')).toEqual([
      ["First name", "Note"],
      ["Zamo", 'Said "hello"; then left'],
    ]);
  });

  it("builds a header plus example template", () => {
    expect(parseCsv(csvTemplate(["First name", "Cell"], ["Zamo", "0821234567"]))).toEqual([
      ["First name", "Cell"],
      ["Zamo", "0821234567"],
    ]);
  });
});
