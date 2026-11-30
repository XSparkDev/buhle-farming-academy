import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "../../auth/context";
import { UserManagement } from "./UserManagement";

// A stand-in database: nothing here reaches Supabase.
const invoke = vi.fn();
vi.mock("../../lib/supabase", () => ({
  supabase: {
    from: () => ({ select: () => ({ order: async () => ({ data: [], error: null }) }) }),
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
  },
}));

function renderUsers() {
  render(
    <AuthContext.Provider
      value={{
        user: { id: "me", name: "Admin", email: "me@example.test", role: "admin" },
        users: [],
        login: () => {},
        logout: () => {},
      }}
    >
      <UserManagement />
    </AuthContext.Provider>
  );
}

async function fillAndCreate(button: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Full name"), "New Person");
  await user.type(screen.getByLabelText("Email"), "new@example.test");
  await user.click(screen.getByRole("button", { name: button }));
}

beforeEach(() => {
  invoke.mockReset();
  invoke.mockImplementation(async (_name: string, { body }: { body: { name: string; email: string; role: string } }) => ({
    data: {
      profile: { id: "new", departments: [], must_change_password: true, ...body },
      tempPassword: "temporary-test-value",
    },
    error: null,
  }));
});
afterEach(cleanup);

describe("adding people", () => {
  it("creates an administrator from its own button, with no departments to tick", async () => {
    const user = userEvent.setup();
    renderUsers();
    await user.click(screen.getByRole("button", { name: "+ Add administrator" }));
    expect(screen.getByRole("heading", { name: "Add an administrator" })).not.toBeNull();
    expect(screen.queryByText(/tick as many as they work in/)).toBeNull();
    expect(screen.getByText(/Only give this to/)).not.toBeNull();
    await fillAndCreate("Create administrator");
    expect(invoke).toHaveBeenCalledWith("admin-create-user", {
      body: { name: "New Person", email: "new@example.test", role: "admin", departments: [] },
    });
    expect(await screen.findByText(/User created/)).not.toBeNull();
  });

  it("still starts an ordinary user as department staff, even after the administrator form", async () => {
    const user = userEvent.setup();
    renderUsers();
    await user.click(screen.getByRole("button", { name: "+ Add administrator" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "+ Add user" }));
    expect((screen.getByRole("combobox", { name: /Access level/ }) as HTMLSelectElement).value).toBe("staff");
    await fillAndCreate("Create user");
    expect(screen.getByRole("alert").textContent).toBe("Tick at least one department.");
    expect(invoke).not.toHaveBeenCalled();
  });
});
