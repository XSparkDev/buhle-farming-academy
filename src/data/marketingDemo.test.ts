import { describe, expect, it } from "vitest";
import { createDemoMarketingDraft } from "./marketingDemo";
import { DEFAULT_MARKETING_CONFIG } from "./marketingSeed";
import { validateMarketingReport } from "./marketingValidation";

describe("Marketing demo draft", () => {
  it("passes every rule, so the sample rows can be saved and submitted as they are", () => {
    const result = validateMarketingReport(createDemoMarketingDraft(), {
      config: DEFAULT_MARKETING_CONFIG,
      today: new Date("2026-10-07"),
    });
    expect(result.issues).toEqual([]);
  });
});
