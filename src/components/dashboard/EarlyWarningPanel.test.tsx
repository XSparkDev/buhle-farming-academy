import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newlyNeedsAttention, summarisePreview } from "../../data/previewSummary";
import type { RagStatus } from "../../types";
import { EarlyWarningPanel } from "./EarlyWarningPanel";
import { newPreviewSession, PreviewSessionContext } from "./previewSession";

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

const rows = (...statuses: RagStatus[]) =>
  statuses.map((status, index) => ({ id: `kpi-${index}`, status, content: <p>Row {index}</p> }));

/** One section whose first KPI can be changed, and left and returned to. */
function Host() {
  const [session] = useState(newPreviewSession);
  const [first, setFirst] = useState<RagStatus>("green");
  const [shown, setShown] = useState(true);
  return (
    <PreviewSessionContext.Provider value={session}>
      {(["green", "amber", "red"] as const).map((status) => (
        <button key={status} type="button" onClick={() => setFirst(status)}>
          make {status}
        </button>
      ))}
      <button type="button" onClick={() => setShown((v) => !v)}>
        leave or return
      </button>
      {shown && <EarlyWarningPanel rows={rows(first, "red")} />}
    </PreviewSessionContext.Provider>
  );
}

const expanded = () =>
  screen.getByRole("button", { name: /Early Warning preview$/ }).getAttribute("aria-expanded") === "true";

describe("preview summary", () => {
  it("counts each kind and leaves out empty ones", () => {
    expect(summarisePreview(["red", "green", "red", "amber", "threshold_unset"])).toBe(
      "2 critical · 1 emerging · 1 on target · 1 not set"
    );
    expect(summarisePreview(["no_data", "not_available"])).toBe("2 no data");
  });

  it("treats only a change to critical or emerging as news", () => {
    const seen = new Map<string, RagStatus>([["a", "green"], ["b", "red"]]);
    expect(newlyNeedsAttention(seen, [{ id: "a", status: "green" }, { id: "b", status: "red" }])).toBe(false);
    expect(newlyNeedsAttention(seen, [{ id: "a", status: "amber" }])).toBe(true);
    expect(newlyNeedsAttention(seen, [{ id: "b", status: "green" }])).toBe(false);
    expect(newlyNeedsAttention(seen, [{ id: "new", status: "red" }])).toBe(false);
  });
});

describe("opening by itself", () => {
  it("stays closed for a KPI that was already critical", () => {
    render(<Host />);
    expect(expanded()).toBe(false);
  });

  it("opens when a KPI changes to emerging, and stays closed once the user closes it", async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByRole("button", { name: "make amber" }));
    expect(expanded()).toBe(true);

    await user.click(screen.getByRole("button", { name: "Collapse Early Warning preview" }));
    await user.click(screen.getByRole("button", { name: "leave or return" }));
    await user.click(screen.getByRole("button", { name: "leave or return" }));
    expect(expanded()).toBe(false);
  });

  it("opens again for a later change, and not for a change back to on target", async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByRole("button", { name: "make red" }));
    await user.click(screen.getByRole("button", { name: "Collapse Early Warning preview" }));
    await user.click(screen.getByRole("button", { name: "make green" }));
    expect(expanded()).toBe(false);
    await user.click(screen.getByRole("button", { name: "make amber" }));
    expect(expanded()).toBe(true);
  });
});
