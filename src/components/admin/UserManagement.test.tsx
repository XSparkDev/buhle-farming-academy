import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "../../auth/context";
import { UserManagement } from "./UserManagement";

// A stand-in database: nothing here reaches Supabase.
const invoke = vi.fn();
const update = vi.fn();
const people = vi.hoisted(() => ({ list: [] as Record<string, unknown>[] }));
vi.mock("../../lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: async () => ({ data: people.list, error: null }) }),
      update: (values: Record<string, unknown>) => {
        update(values);
        return {
          eq: (_: string, id: string) => ({
            select: () => ({
              single: async () => ({ data: { ...people.list.find((p) => p.id === id), ...values }, error: null }),
            }),
          }),
        };
      },
    }),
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
  people.list = [];
  update.mockReset();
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

describe("taking access away", () => {
  const person = (role: string, departments: string[]) => ({
    id: "p1", name: "Pat Example", email: "pat@example.test", role, departments, must_change_password: false,
  });
  const chips = async () => within(await screen.findByRole("group", { name: "Departments for pat@example.test" }));
  const confirmBox = () => screen.getByRole("alertdialog");

  it("shows granted departments as tags with a cross, and asks before removing one", async () => {
    people.list = [person("finance", ["finance", "hr"])];
    const user = userEvent.setup();
    renderUsers();
    const finance = (await chips()).getByRole("checkbox", { name: "Finance" });
    expect(finance.closest("label")!.textContent).toBe("Finance×");
    expect((await chips()).getByRole("checkbox", { name: "Operations" }).closest("label")!.textContent).toBe("Operations");

    await user.click(finance);
    expect(confirmBox().textContent).toContain("Pat Example will no longer be able to open Finance.");
    expect(update).not.toHaveBeenCalled();
    await user.click(within(confirmBox()).getByRole("button", { name: "Cancel" }));
    expect(update).not.toHaveBeenCalled();

    await user.click(finance);
    await user.click(within(confirmBox()).getByRole("button", { name: "Yes, remove access" }));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ departments: ["hr"] }));
  });

  it("does not ask when access is only added", async () => {
    people.list = [person("finance", ["finance"])];
    const user = userEvent.setup();
    renderUsers();
    await user.click((await chips()).getByRole("checkbox", { name: "Operations" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ departments: ["finance", "operations"] }));
  });

  it("asks before an administrator is moved to a lower level", async () => {
    people.list = [person("admin", [])];
    const user = userEvent.setup();
    renderUsers();
    await user.selectOptions(await screen.findByLabelText("Access level for pat@example.test"), "executive");
    expect(confirmBox().textContent).toContain("from Administrator to Executive");
    expect(update).not.toHaveBeenCalled();
    await user.click(within(confirmBox()).getByRole("button", { name: "Yes, remove access" }));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ role: "executive" }));
  });

  it("asks before a user is removed", async () => {
    people.list = [person("finance", ["finance"])];
    const user = userEvent.setup();
    renderUsers();
    await user.click(await screen.findByRole("button", { name: "Remove pat@example.test" }));
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Yes, remove" })).toBeTruthy();
  });
});

