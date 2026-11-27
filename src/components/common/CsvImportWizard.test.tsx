import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CsvImportWizard } from "./CsvImportWizard";
import { ToastProvider } from "./ToastContext";
import { websiteCsvSpec } from "../../data/marketingCsv";
import type { WebsiteActivityRecord } from "../../types/marketing";

const VALID = [
  "Period,Start date,End date,Sessions,Unique visitors,Enquiries from site,Conversions",
  "2026-09,2026-09-01,2026-09-30,3000,2500,40,12",
].join("\n");

function setup(onCommit: (records: WebsiteActivityRecord[], mode: "replace" | "append") => void) {
  const user = userEvent.setup();
  render(
    <ToastProvider>
      <CsvImportWizard
        spec={websiteCsvSpec()}
        existingCount={2}
        onCommit={onCommit}
        onCancel={() => {}}
      />
    </ToastProvider>
  );
  return user;
}

async function upload(user: ReturnType<typeof userEvent.setup>, content: string, name = "website.csv") {
  const file = new File([content], name, { type: "text/csv" });
  await user.upload(screen.getByLabelText(/CSV file/), file);
  await screen.findByText(new RegExp(`Read ${name}`));
  await user.click(screen.getByRole("button", { name: /Validate rows/ }));
}

describe("CsvImportWizard", () => {
  it("imports the accepted rows in append mode", async () => {
    const onCommit = vi.fn();
    const user = setup(onCommit);

    await upload(user, VALID);
    await user.click(screen.getByRole("radio", { name: /Append the imported rows/ }));
    await user.click(screen.getByRole("button", { name: /Import 1 row/ }));

    expect(onCommit).toHaveBeenCalledTimes(1);
    const [records, mode] = onCommit.mock.calls[0];
    expect(mode).toBe("append");
    expect(records).toHaveLength(1);
    expect(records[0].sessions).toBe(3000);
  });

  it("defaults to replace mode", async () => {
    const onCommit = vi.fn();
    const user = setup(onCommit);

    await upload(user, VALID);
    await user.click(screen.getByRole("button", { name: /Import 1 row/ }));

    expect(onCommit.mock.calls[0][1]).toBe("replace");
  });

  it("lists rejected rows with the reason and blocks the import", async () => {
    const onCommit = vi.fn();
    const user = setup(onCommit);

    await upload(
      user,
      [
        "Period,Start date,End date,Sessions,Unique visitors,Enquiries from site,Conversions",
        "2026-09,2026-09-01,2026-09-30,100,200,40,12",
      ].join("\n"),
      "bad.csv"
    );

    expect(await screen.findByText(/Unique visitors cannot exceed sessions/)).toBeTruthy();
    expect((screen.getByRole("button", { name: /Import 0 row/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();
  });
});
