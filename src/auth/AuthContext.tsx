import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppUser, Department, Role } from "../types";
import { DEMO_USERS } from "../data/demoData";
import { supabase } from "../lib/supabase";
import { clearCache, hydrate } from "../data/storage";

// Supabase Auth (email + password). The user's role comes from the `profiles`
// table (admin-controlled, never from user-editable metadata). After sign-in the
// data layer is hydrated with only what that role may read before the app renders.

interface AuthContextValue {
  user: AppUser | null;
  /** Demo personas — used only to prefill the login form's email; they still need their password. */
  users: AppUser[];
  /** True while restoring a saved session / loading the user's data. */
  loading: boolean;
  /** Resolves to an error message, or null on success. */
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function establish(userId: string): Promise<{ user: AppUser } | { error: string }> {
  const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) return { error: `Could not load your profile: ${error.message}` };
  if (!profile) return { error: "No profile exists for this account. Contact your System Administrator." };
  if (!profile.role) {
    return { error: "Your account has no role assigned yet. Contact your System Administrator." };
  }
  try {
    await hydrate(profile.role as Role);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not load data." };
  }
  return {
    user: {
      id: profile.id,
      name: profile.name || profile.email,
      email: profile.email,
      role: profile.role as Role,
      department: (profile.department ?? undefined) as Department | undefined,
    },
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);

  // Restore a saved session on load.
  useEffect(() => {
    alive.current = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        const res = await establish(data.session.user.id);
        if (!alive.current) return;
        if ("user" in res) setUser(res.user);
        else await supabase.auth.signOut();
      }
      if (alive.current) setLoading(false);
    })();
    // Session ended elsewhere (sign-out in another tab, expired refresh token).
    // Keep this callback synchronous — awaiting supabase calls inside it can deadlock.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        clearCache();
        setUser(null);
      }
    });
    return () => {
      alive.current = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) return error?.message ?? "Sign-in failed.";
    // Don't toggle the global `loading` flag here: that swaps in the loading screen,
    // unmounting the login form and losing any error it should show. The form shows
    // its own "signing in" state instead.
    const res = await establish(data.user.id);
    if ("error" in res) {
      await supabase.auth.signOut();
      return res.error;
    }
    setUser(res.user);
    return null;
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    clearCache();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, users: DEMO_USERS, loading, login, logout }),
    [user, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
