import { createContext } from "react";
import type { AppUser } from "../types";

export interface AuthContextValue {
  user: AppUser | null;
  /** The built-in demo list. Empty with real sign-in. */
  users: AppUser[];
  /** Demo sign-in used by the automated tests. Does nothing with real sign-in. */
  login: (userId: string) => void;
  logout: () => void;
  /** True with real (Supabase) sign-in, where users are managed in the database. */
  managed?: boolean;
  /** True while a saved session is being restored. */
  loading?: boolean;
  /** Signed in with a temporary password; must choose their own first. */
  mustChangePassword?: boolean;
  /** Resolves to an error message, or null on success. */
  signIn?: (email: string, password: string) => Promise<string | null>;
  /** Resolves to an error message, or null on success. */
  changePassword?: (password: string) => Promise<string | null>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
