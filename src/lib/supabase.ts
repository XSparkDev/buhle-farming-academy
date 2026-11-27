import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  throw new Error(
    "Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Add them to .env.local (see .env.example).",
  );
}

// The anon key is public by design: every table is protected by RLS, so what a
// signed-in user can read or write is decided by the database, not this client.
export const supabase = createClient<Database>(url, anonKey);
