import { useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEMO_USERS } from "../data/demoData";
import { useOptionalDataStore } from "../data/DataStoreContext";
import { AuthContext, type AuthContextValue } from "./context";

// This provider is the demo sign-in the automated tests use. The application
// itself signs in through SupabaseAuthProvider, which fills the same context, so
// no page needs to know which of the two is in use.
//
// The user list is the data store's list. When a provider harness places auth
// above the store (some older tests do), the seeded demo list is used instead.

export function AuthProvider({ children }: { children: ReactNode }) {
  const store = useOptionalDataStore();
  const users = store?.users ?? DEMO_USERS;
  const [userId, setUserId] = useState<string | null>(null);

  const user = useMemo(
    () => users.find((u) => u.id === userId && u.active !== false) ?? null,
    [users, userId]
  );

  // A deactivated user is signed out rather than left holding a session that
  // no longer has a user record.
  useEffect(() => {
    if (userId && !users.some((u) => u.id === userId && u.active !== false)) {
      setUserId(null);
    }
  }, [users, userId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      users,
      login: (id: string) => {
        const found = users.find((u) => u.id === id && u.active !== false);
        if (found) setUserId(found.id);
      },
      logout: () => setUserId(null),
    }),
    [user, users]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
