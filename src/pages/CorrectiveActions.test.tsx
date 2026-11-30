import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { useEffect, type ReactNode } from "react";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { ToastProvider } from "../components/common/ToastContext";
import { DataStoreProvider, useDataStore } from "../data/DataStoreContext";
import { CorrectiveActions } from "./CorrectiveActions";

const latest = {} as { store: ReturnType<typeof useDataStore> };

function Probe() {
  const value = useDataStore();
  useEffect(() => {
    latest.store = value;
  });
  return null;
}

function SignedIn({ children }: { children: ReactNode }) {
  const { user, users, login } = useAuth();
  useEffect(() => {
    if (!user) login(users.find((u) => u.role === "admin")!.id);
  }, [user, users, login]);
  return <>{children}</>;
}

function renderPage() {
  render(
    <MemoryRouter>
      <ToastProvider>
        <DataStoreProvider>
          <AuthProvider>
            <SignedIn>
              <Probe />
              <CorrectiveActions />
            </SignedIn>
          </AuthProvider>
        </DataStoreProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

const rowFor = (ownerName: string) => screen.getByRole("cell", { name: ownerName }).closest("tr")!;
const statusOf = (ownerName: string) => latest.store.actions.find((a) => a.owner === ownerName)!.status;

afterEach(cleanup);

describe("Corrective Actions", () => {
  it("completes an overdue action in one click", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(statusOf("Farm Manager")).toBe("Overdue");
    await user.click(within(rowFor("Farm Manager")).getByRole("button", { name: "Mark completed" }));
    expect(statusOf("Farm Manager")).toBe("Completed");
    expect(within(rowFor("Farm Manager")).queryByRole("button")).toBeNull();
    expect(latest.store.auditLog.at(-1)?.summary).toBe("Action moved from Overdue to Completed.");
  });

  it("says what each button will do", () => {
    renderPage();
    expect(within(rowFor("HR Manager")).getByRole("button", { name: "Start" })).not.toBeNull();
    expect(within(rowFor("CFO")).getByRole("button", { name: "Mark completed" })).not.toBeNull();
  });

  it("undoes the last change from the confirmation", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(rowFor("Farm Manager")).getByRole("button", { name: "Mark completed" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(statusOf("Farm Manager")).toBe("Overdue");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(latest.store.auditLog.at(-1)?.summary).toBe("Undone: action moved from Completed back to Overdue.");
  });

  it("does not let an older Undo overwrite a later step", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(rowFor("HR Manager")).getByRole("button", { name: "Start" }));
    await user.click(within(rowFor("HR Manager")).getByRole("button", { name: "Mark completed" }));
    const [olderUndo] = screen.getAllByRole("button", { name: "Undo" });
    await user.click(olderUndo);
    expect(statusOf("HR Manager")).toBe("Completed");
  });
});
