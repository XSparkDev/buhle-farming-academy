import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { DataStoreProvider, useDataStore, type DataStoreValue } from "../data/DataStoreContext";
import { ToastProvider } from "../components/common/ToastContext";
import { Login } from "./Login";

let currentStore: DataStoreValue;

function StoreProbe() {
  const store = useDataStore();
  useEffect(() => {
    currentStore = store;
  }, [store]);
  return null;
}

function AuthProbe() {
  const { user, login } = useAuth();
  return (
    <div>
      <span data-testid="who">{user?.name ?? "signed-out"}</span>
      <button type="button" onClick={() => login("u2")}>
        sign in lindiwe
      </button>
    </div>
  );
}

function renderLogin(children: ReactNode = <Login />) {
  return render(
    <ToastProvider>
      <DataStoreProvider>
        <AuthProvider>
          <StoreProbe />
          {children}
        </AuthProvider>
      </DataStoreProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  currentStore = undefined as unknown as DataStoreValue;
});

describe("login list and store users", () => {
  it("shows a newly added user immediately", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(screen.getByRole("button", { name: /Demo accounts/ }));

    expect(screen.queryByText("New person")).toBeNull();
    act(() => {
      currentStore.addUser({
        id: "u-new",
        name: "New person",
        email: "new@buhle.demo",
        role: "marketing",
        access: ["/marketing"],
        active: true,
      });
    });

    expect(await screen.findByText("New person")).toBeTruthy();
  });

  it("removes a deactivated user from the login list", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(screen.getByRole("button", { name: /Demo accounts/ }));
    expect(screen.getByText("Lindiwe Dlamini")).toBeTruthy();

    act(() => currentStore.updateUser("u2", { active: false }));

    expect(screen.queryByText("Lindiwe Dlamini")).toBeNull();
  });

  it("signs out a user who is deactivated mid-session", async () => {
    const user = userEvent.setup();
    renderLogin(<AuthProbe />);

    await user.click(screen.getByRole("button", { name: /sign in lindiwe/ }));
    expect(screen.getByTestId("who").textContent).toBe("Lindiwe Dlamini");

    act(() => currentStore.updateUser("u2", { active: false }));
    expect(screen.getByTestId("who").textContent).toBe("signed-out");
  });
});
