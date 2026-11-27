import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppUser } from "../types";
import { DEMO_USERS } from "../data/demoData";
import { useOptionalDataStore } from "../data/DataStoreContext";

// MVP auth: demo-mode user selection. Real deployment will use Supabase Auth
// (email/password, RLS-backed roles) per the technical recommendation - this
// context's shape is designed to swap in that implementation without touching
// any page component.
//
// The user list is the data store's list. The store is the outer provider in
// the application, so adding, deactivating or re-granting a user in
// Administration is reflected on the login screen, the navigation and the
// route guards immediately. When a provider harness places auth above the
// store (some older tests do), the seeded demo list is used instead.

interface AuthContextValue {
  user: AppUser | null;
  users: AppUser[];
  login: (userId: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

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
