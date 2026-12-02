import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// A signed-in administrator, without a database.
vi.mock("./lib/supabase", () => {
  const profile = { id: "t1", name: "Test Admin", email: "admin@example.test", role: "admin", departments: [] };
  const rows = { data: [profile], error: null };
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: { user: { id: "t1" } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        signOut: async () => ({ error: null }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }),
          order: async () => rows,
        }),
      }),
    },
  };
});

import App from "./App";

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

beforeEach(() => {
  localStorage.clear();
  // The top navigation measures itself; the test browser has no layout.
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("the application", () => {
  it("runs on real data, even in a browser that had chosen sample data", async () => {
    localStorage.setItem("buhle.dataMode", "sample");
    open("/");
    expect((await screen.findAllByText("No data yet", {}, { timeout: 15000 })).length).toBeGreaterThan(0);
  });

  it("shows no data banner across the top", async () => {
    open("/");
    await screen.findByRole("heading", { level: 1 }, { timeout: 15000 });
    expect(screen.queryByText(/DEMO \/ SAMPLE DATA|^REAL DATA/)).toBeNull();
  });

  it("offers no switch to sample data in Administration", async () => {
    open("/admin");
    expect(await screen.findByRole("heading", { level: 1 }, { timeout: 15000 })).not.toBeNull();
    expect(screen.queryByText("Data shown in the dashboard")).toBeNull();
    expect(screen.queryByRole("button", { name: /sample data|real data/i })).toBeNull();
  });

  it("protects its text from being copied", async () => {
    open("/");
    const heading = await screen.findByRole("heading", { level: 1 }, { timeout: 15000 });
    expect(heading.dispatchEvent(new Event("copy", { bubbles: true, cancelable: true }))).toBe(false);
  });
});
