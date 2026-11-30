// Admin-only user management, called from the Administration page with the
// signed-in admin's session. The service-role key never leaves this function.
//   (default)               create a user with a temporary password, role and departments
//   action "reset-password" give a user a new temporary password
//   action "delete-user"    remove a user and their login
// A temporary password sets profiles.must_change_password, so the app makes the
// person choose their own on next sign-in (the database clears the flag when the
// password really changes).
import { createClient } from "jsr:@supabase/supabase-js@2";

const ROLES = ["board", "executive", "department_manager", "finance", "operations", "farm", "hr", "marketing", "alumni", "business_development", "admin"];
const DEPARTMENTS = ["finance", "operations", "farm", "hr", "marketing", "alumni", "business_development"];
const DEPARTMENT_NAMES: Record<string, string> = {
  finance: "Finance",
  operations: "Operations",
  farm: "Commercial Farming",
  hr: "Human Resources",
  marketing: "Marketing",
  alumni: "Alumni",
  business_development: "Business Development",
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// 14 characters from an alphabet without look-alikes (0/O, 1/l/I).
function tempPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // Who is calling, and are they an admin?
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: caller, error: callerErr } = await admin.auth.getUser(token);
  if (callerErr || !caller.user) return json({ error: "Please sign in again." }, 401);
  const { data: callerProfile } = await admin.from("profiles").select("role").eq("id", caller.user.id).maybeSingle();
  if (callerProfile?.role !== "admin") return json({ error: "Only administrators can manage users." }, 403);

  let body: { action?: unknown; userId?: unknown; name?: unknown; email?: unknown; role?: unknown; departments?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  // Reset an existing user's password to a new temporary one.
  if (body.action === "reset-password") {
    const userId = typeof body.userId === "string" ? body.userId : "";
    if (!userId) return json({ error: "Choose a user." }, 400);
    if (userId === caller.user.id) return json({ error: "You cannot reset your own password here." }, 400);
    const { data: target } = await admin.from("profiles").select("email").eq("id", userId).maybeSingle();
    if (!target) return json({ error: "That user no longer exists." }, 404);
    const newPassword = tempPassword();
    const { error: resetErr } = await admin.auth.admin.updateUserById(userId, { password: newPassword });
    if (resetErr) return json({ error: resetErr.message }, 400);
    // After the password update (whose trigger clears the flag), so it stays set.
    const { error: flagErr } = await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
    if (flagErr) return json({ error: `Password was reset but could not be marked temporary: ${flagErr.message}` }, 500);
    return json({ email: target.email, tempPassword: newPassword });
  }
  // Remove a user: deletes their login; their profile goes with it, and their name
  // is cleared (set to null) on anything they changed.
  if (body.action === "delete-user") {
    const userId = typeof body.userId === "string" ? body.userId : "";
    if (!userId) return json({ error: "Choose a user." }, 400);
    if (userId === caller.user.id) return json({ error: "You cannot remove your own account." }, 400);
    const { data: target } = await admin.from("profiles").select("email").eq("id", userId).maybeSingle();
    if (!target) return json({ error: "That user no longer exists." }, 404);
    const { error: delErr } = await admin.auth.admin.deleteUser(userId);
    if (delErr) return json({ error: delErr.message }, 400);
    return json({ email: target.email, deleted: true });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = typeof body.role === "string" ? body.role : "";
  const departments = Array.isArray(body.departments) ? [...new Set(body.departments.filter((d) => typeof d === "string"))] as string[] : [];

  if (!name) return json({ error: "Enter the person's name." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (!ROLES.includes(role)) return json({ error: "Choose an access level." }, 400);
  if (departments.some((d) => !DEPARTMENTS.includes(d))) return json({ error: "Unknown department." }, 400);
  const needsDepartment = DEPARTMENTS.includes(role) || role === "department_manager";
  if (needsDepartment && departments.length === 0) return json({ error: "Choose at least one department." }, 400);
  if (DEPARTMENTS.includes(role) && !departments.includes(role)) departments.unshift(role);

  const password = tempPassword();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  });
  if (createErr || !created.user) {
    const msg = createErr?.message ?? "Could not create the user.";
    return json({ error: /already/i.test(msg) ? "A user with this email already exists." : msg }, 400);
  }

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .upsert({
      id: created.user.id,
      name,
      email,
      role,
      departments,
      must_change_password: true,
      department: departments.length ? departments.map((d) => DEPARTMENT_NAMES[d]).join(", ") : null,
    })
    .select()
    .single();
  if (profileErr) {
    // Don't leave a login behind with no role.
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: `Could not save the profile: ${profileErr.message}` }, 500);
  }

  return json({ profile, tempPassword: password });
});
