// Checks RLS through the real API: signs in as each demo user and tries
// reads/writes that should (or should not) work. Run: node scripts/test-rls.mjs
// Reads .env.local and demo-passwords.local (both gitignored).
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const pw = Object.fromEntries(
  readFileSync("demo-passwords.local", "utf8").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.trim().split(/\s+/)),
);

const mk = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
async function as(email) {
  const c = mk();
  const { error } = await c.auth.signInWithPassword({ email, password: pw[email] });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}

let failures = 0;
function check(label, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? "  — " + detail : ""}`);
}
// A write is "blocked" if it errors OR affects zero rows (RLS hides rows on update/delete).
const blocked = (r) => !!r.error || (r.data ?? []).length === 0;

const fin = await as("pieter@buhle.demo");
const board = await as("thabo@buhle.demo");
const hr = await as("ayanda@buhle.demo");
const admin = await as("admin@buhle.demo");
const exec = await as("lindiwe@buhle.demo");
const anon = mk();

// --- finance user ---
let r = await fin.from("hr_employees").insert({ id: "rls-x", name: "x", status: "Active", start_date: "2026-01-01" }).select();
check("finance cannot insert into hr_employees", blocked(r), r.error?.message);
r = await fin.from("hr_employees").select("id");
check("finance reads 0 hr_employees", !r.error && r.data.length === 0, `${r.data?.length} rows`);
r = await fin.from("finance_entries").insert({ id: "rls-t", period: "2026-10", type: "income", category: "RLS test", budget_amount: 1, actual_amount: 1 }).select();
check("finance CAN insert finance_entries", !r.error && r.data.length === 1, r.error?.message);
r = await fin.from("finance_entries").delete().eq("id", "rls-t").select();
check("finance CAN delete its test row", !r.error && r.data.length === 1, r.error?.message);
// kpi_snapshots has no delete policy by design, so use an upsert of an existing real KPI
// (a no-op rewrite) rather than inserting junk that can't be cleaned up.
const existing = await fin.from("kpi_snapshots").select("kpi_id,kpi").eq("kpi_id", "kpi-revenue").maybeSingle();
if (existing.data) {
  r = await fin.from("kpi_snapshots").upsert({ kpi_id: "kpi-revenue", kpi: existing.data.kpi }).select();
  check("finance CAN upsert kpi_snapshots", !r.error && r.data.length === 1, r.error?.message);
}

// --- board user ---
r = await board.from("kpi_snapshots").insert({ kpi_id: "rls-k", kpi: {} }).select();
check("board cannot insert kpi_snapshots", blocked(r), r.error?.message);
r = await board.from("kpi_snapshots").update({ kpi: {} }).eq("kpi_id", "kpi-revenue").select();
check("board cannot overwrite a KPI snapshot", blocked(r), r.error?.message);
r = await board.from("finance_entries").select("id");
check("board reads 0 finance_entries", !r.error && r.data.length === 0, `${r.data?.length} rows`);
r = await board.from("profiles").update({ role: "admin" }).eq("email", "thabo@buhle.demo").select();
check("board cannot promote self to admin", blocked(r), r.error?.message);
r = await board.from("profiles").select("email");
check("board sees only own profile", !r.error && r.data.length === 1, `${r.data?.length} rows`);

// --- hr user ---
r = await hr.from("finance_entries").select("id");
check("hr reads 0 finance_entries", !r.error && r.data.length === 0, `${r.data?.length} rows`);
r = await hr.from("hr_employees").update({ name: "Bongani Radebe" }).eq("id", "e1").select();
check("hr CAN update hr_employees", !r.error && r.data.length === 1, r.error?.message);

// --- kpi_thresholds: admin-only writes, readable by every role ---
r = await board.from("kpi_thresholds").insert({ kpi_id: "rls-thr", target: 1, green_threshold: 1, amber_threshold: 0 }).select();
check("board cannot insert kpi_thresholds", blocked(r), r.error?.message);
r = await fin.from("kpi_thresholds").insert({ kpi_id: "rls-thr", target: 1, green_threshold: 1, amber_threshold: 0 }).select();
check("finance cannot insert kpi_thresholds", blocked(r), r.error?.message);
r = await admin.from("kpi_thresholds").insert({ kpi_id: "rls-thr", target: 1, green_threshold: 1, amber_threshold: 0 }).select();
check("admin CAN insert kpi_thresholds", !r.error && r.data.length === 1, r.error?.message);
r = await board.from("kpi_thresholds").select("kpi_id").eq("kpi_id", "rls-thr");
check("board CAN read kpi_thresholds", !r.error && r.data.length === 1, r.error?.message ?? `${r.data.length} rows`);
r = await board.from("kpi_thresholds").delete().eq("kpi_id", "rls-thr").select();
check("board cannot delete kpi_thresholds", blocked(r), r.error?.message);
r = await admin.from("kpi_thresholds").delete().eq("kpi_id", "rls-thr").select();
check("admin CAN delete its test threshold", !r.error && r.data.length === 1, r.error?.message);

// --- corrective_actions: status only; own department, or executive/admin ---
r = await board.from("corrective_actions").select("id");
check("board CAN read corrective_actions", !r.error && r.data.length >= 6, r.error?.message ?? `${r.data.length} rows`);
r = await board.from("corrective_actions").update({ status: "Completed" }).eq("id", "act-1").select();
check("board cannot update an action", blocked(r), r.error?.message);
r = await hr.from("corrective_actions").update({ status: "Completed" }).eq("id", "act-1").select();
check("hr cannot update a Finance action", blocked(r), r.error?.message);
r = await fin.from("corrective_actions").update({ description: "hacked" }).eq("id", "act-1").select();
check("finance cannot edit an action's description", blocked(r), r.error?.message);
r = await fin.from("corrective_actions").insert({ id: "rls-a", risk_id: "risk-1", department_role: "finance", description: "x", owner: "x", due_date: "2026-01-01", status: "Open" }).select();
check("finance cannot insert actions", blocked(r), r.error?.message);
const orig = (await fin.from("corrective_actions").select("status").eq("id", "act-1").single()).data?.status;
r = await fin.from("corrective_actions").update({ status: "Cancelled" }).eq("id", "act-1").select();
check("finance CAN change its own action's status", !r.error && r.data.length === 1 && r.data[0].updated_by, r.error?.message);
r = await exec.from("corrective_actions").update({ status: orig }).eq("id", "act-1").select();
check("executive CAN change any action's status (restored)", !r.error && r.data.length === 1 && r.data[0].status === orig, r.error?.message);
r = await exec.from("corrective_action_history").select("from_status,to_status").eq("action_id", "act-1").order("id", { ascending: false }).limit(2);
check("status changes are recorded in history", !r.error && r.data.length === 2 && r.data[0].to_status === orig && r.data[1].to_status === "Cancelled", r.error?.message ?? JSON.stringify(r.data));
r = await fin.from("corrective_action_history").select("id");
check("finance reads 0 history rows", !r.error && r.data.length === 0, `${r.data?.length} rows`);
r = await exec.from("corrective_action_history").insert({ action_id: "act-1", to_status: "Completed" }).select();
check("nobody can forge history", blocked(r), r.error?.message);

// --- multiple departments: give the finance user HR too, check, then restore ---
const pieterId = (await fin.auth.getUser()).data.user.id;
r = await fin.from("profiles").update({ departments: ["finance", "hr"] }).eq("id", pieterId).select();
check("a user cannot add departments to themselves", blocked(r), r.error?.message);
r = await fin.from("profiles").update({ must_change_password: false }).eq("id", pieterId).select();
check("a user cannot clear their own temporary-password flag", blocked(r), r.error?.message);
r = await admin.from("profiles").update({ departments: ["finance", "admin"] }).eq("id", pieterId).select();
check("'admin' cannot be given as a department", !!r.error, r.error?.message ?? "accepted");
r = await admin.from("profiles").update({ departments: ["finance", "hr"] }).eq("id", pieterId).select();
check("admin CAN allocate finance + hr", !r.error && r.data.length === 1, r.error?.message);
r = await fin.from("hr_employees").select("id");
check("finance+hr user now reads hr_employees", !r.error && r.data.length > 0, r.error?.message ?? `${r.data.length} rows`);
r = await fin.from("finance_entries").select("id");
check("finance+hr user still reads finance_entries", !r.error && r.data.length > 0, r.error?.message ?? `${r.data.length} rows`);
const restoreHr = await fin.from("corrective_actions").select("id,status").eq("department_role", "hr").limit(1).single();
r = await fin.from("corrective_actions").update({ status: restoreHr.data.status }).eq("id", restoreHr.data.id).select();
check("finance+hr user CAN update an HR action", !r.error && r.data.length === 1, r.error?.message);
r = await admin.from("profiles").update({ departments: ["finance"] }).eq("id", pieterId).select();
check("departments restored to finance only", !r.error && r.data[0].departments.join() === "finance", r.error?.message);
r = await fin.from("hr_employees").select("id");
check("after removal, reads 0 hr_employees again", !r.error && r.data.length === 0, `${r.data?.length} rows`);

// --- data rules (migration 0009): the database rejects bad values from any client ---
r = await fin.from("finance_entries").insert({ id: "rls-p", period: "2099-13", type: "income", category: "Other Income", budget_amount: 1, actual_amount: 1 }).select();
check("impossible month is rejected", !!r.error, r.error?.message ?? "accepted");
r = await fin.from("finance_entries").insert({ id: "rls-p", period: "2099-01", type: "income", category: "Other Income", budget_amount: 1, actual_amount: 1 }).select();
check("future month is rejected", !!r.error, r.error?.message ?? "accepted");
r = await fin.from("finance_entries").insert({ id: "rls-p", period: "2026-01", type: "income", category: "Other Income", budget_amount: -1, actual_amount: 1 }).select();
check("negative amount is rejected", !!r.error, r.error?.message ?? "accepted");
r = await hr.from("hr_attendance").insert({ id: "rls-a", period: "2026-01", scheduled_days: 10, absent_days: 20 }).select();
check("absent days above scheduled are rejected", !!r.error, r.error?.message ?? "accepted");
r = await hr.from("hr_records").insert({ store: "payroll", id: "rls-r", data: { id: "rls-r", period: "2026-01", totalTransactions: 10, correctTransactions: 500 } }).select();
check("payroll correct above total is rejected", !!r.error, r.error?.message ?? "accepted");
r = await hr.from("hr_records").insert({ store: "enps", id: "rls-r", data: { id: "rls-r", period: "abcd", promoters: 1, passives: 1, detractors: 1 } }).select();
check("malformed quarter is rejected", !!r.error, r.error?.message ?? "accepted");
r = await hr.from("hr_records").insert({ store: "compliance", id: "rls-r", data: { id: "rls-r", policy: "x", period: "2026-Q1", applicableCount: 5, compliantCount: 50, nonCompliantCount: 0 } }).select();
check("compliance part above total is rejected", !!r.error, r.error?.message ?? "accepted");
r = await hr.from("hr_records").insert({ store: "payroll", id: "rls-r", data: { id: "rls-r", period: "2026-01", totalTransactions: 10, correctTransactions: 9 } }).select();
check("a valid payroll row is accepted", !r.error && r.data.length === 1, r.error?.message);
await hr.from("hr_records").delete().eq("id", "rls-r");

// --- not signed in ---
for (const t of ["hr_employees", "finance_entries", "profiles", "kpi_snapshots", "kpi_thresholds", "corrective_actions", "corrective_action_history"]) {
  r = await anon.from(t).select("*");
  check(`anon reads 0 rows from ${t}`, !r.error ? r.data.length === 0 : true, r.error?.message ?? `${r.data.length} rows`);
}

console.log(failures ? `\n${failures} FAILED` : "\nall checks passed");
process.exit(failures ? 1 : 0);
