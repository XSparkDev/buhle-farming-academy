import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppUser } from "../types";
import { supabase } from "../lib/supabase";
import { AuthContext, type AuthContextValue } from "./context";
import { userFromProfile } from "./profileUser";

// Real sign-in: Supabase Auth for the password, and the admin-controlled
// `profiles` table for what the person may open.

type Session = { user: AppUser; mustChangePassword: boolean };

async function establish(userId: string): Promise<Session | { error: string }> {
  const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) return { error: `Could not load your profile: ${error.message}` };
  if (!profile) return { error: "No profile exists for this account. Contact your System Administrator." };
  if (!profile.role) return { error: "Your account has no role assigned yet. Contact your System Administrator." };
  return { user: userFromProfile(profile), mustChangePassword: Boolean(profile.must_change_password) };
}

export function SupabaseAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        const result = await establish(data.session.user.id);
        if (!alive) return;
        if ("user" in result) setSession(result);
        else await supabase.auth.signOut();
      }
      if (alive) setLoading(false);
    })();
    // Signed out elsewhere, or the session expired. This callback must stay
    // synchronous: awaiting Supabase calls inside it can deadlock.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setSession(null);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) return error?.message ?? "Sign-in failed.";
    const result = await establish(data.user.id);
    if ("error" in result) {
      await supabase.auth.signOut();
      return result.error;
    }
    setSession(result);
    return null;
  }, []);

  const logout = useCallback(() => {
    setSession(null);
    void supabase.auth.signOut();
  }, []);

  const changePassword = useCallback(async (password: string) => {
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error || !data.user) return error?.message ?? "Could not change your password.";
    // The database clears the temporary-password flag when the password really
    // changes; it is read back to be sure.
    const { data: profile, error: readError } = await supabase
      .from("profiles")
      .select("must_change_password")
      .eq("id", data.user.id)
      .maybeSingle();
    if (readError) return `Your password was changed, but your account could not be refreshed: ${readError.message}`;
    if (profile?.must_change_password) {
      return "Your password was changed, but your account still needs attention. Contact your System Administrator.";
    }
    setSession((current) => (current ? { ...current, mustChangePassword: false } : current));
    return null;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      users: [],
      login: () => {},
      logout,
      managed: true,
      loading,
      mustChangePassword: session?.mustChangePassword ?? false,
      signIn,
      changePassword,
    }),
    [session, loading, logout, signIn, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
