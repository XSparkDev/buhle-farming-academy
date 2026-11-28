// Data layer: an in-memory cache backed by Supabase.
//
// The public API (loadJson / saveJson / saveJsonSilently / removeKey) is the same
// one the old localStorage version had, so hrStore / financeStore / hrKpiExtras and
// every component keep working unchanged. Reads are synchronous from the cache;
// hydrate() fills the cache once after sign-in, loading only the tables the signed-in
// role may read (RLS is the real enforcement — a denied table just comes back empty).
// Writes update the cache immediately (optimistic), then sync to Supabase in order;
// if a write is rejected the cache is rolled back and "buhle-sync-error" is fired.
import { supabase } from "../lib/supabase";
import type { Json } from "../lib/database.types";
import { canReadFinanceData, canReadHrData } from "../auth/permissions";
import type { ActionStatus, CorrectiveAction, Kpi, Role } from "../types";

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

interface ListBinding {
  kind: "list";
  table: "hr_employees" | "hr_attendance" | "finance_entries";
  group: "hr" | "finance";
  toRow: (item: Obj) => Obj;
  fromRow: (row: Obj) => Obj;
}
interface RecordsBinding {
  kind: "records";
  store: string;
}
interface ConfigBinding {
  kind: "config";
}
type Binding = ListBinding | RecordsBinding | ConfigBinding;

const orUndef = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

const BINDINGS: Record<string, Binding> = {
  buhle_hr_employees_v1: {
    kind: "list",
    table: "hr_employees",
    group: "hr",
    toRow: (e) => ({
      id: e.id, name: e.name, status: e.status, start_date: e.startDate,
      exit_date: e.exitDate ?? null, exit_reason: e.exitReason ?? null,
      gender: e.gender ?? null, age_group: e.ageGroup ?? null,
    }),
    fromRow: (r) => ({
      id: r.id, name: r.name, status: r.status, startDate: r.start_date,
      exitDate: orUndef(r.exit_date), exitReason: orUndef(r.exit_reason),
      gender: orUndef(r.gender), ageGroup: orUndef(r.age_group),
    }),
  },
  buhle_hr_attendance_v1: {
    kind: "list",
    table: "hr_attendance",
    group: "hr",
    toRow: (a) => ({
      id: a.id, period: a.period, scheduled_days: a.scheduledDays,
      absent_days: a.absentDays, notes: a.notes ?? null,
    }),
    fromRow: (r) => ({
      id: r.id, period: r.period, scheduledDays: r.scheduled_days,
      absentDays: r.absent_days, notes: orUndef(r.notes),
    }),
  },
  buhle_finance_entries_v1: {
    kind: "list",
    table: "finance_entries",
    group: "finance",
    toRow: (e) => ({
      id: e.id, period: e.period, type: e.type, category: e.category,
      budget_amount: e.budgetAmount, actual_amount: e.actualAmount,
    }),
    fromRow: (r) => ({
      id: r.id, period: r.period, type: r.type, category: r.category,
      budgetAmount: r.budget_amount, actualAmount: r.actual_amount,
    }),
  },
  buhle_hr_vacancies_v1: { kind: "records", store: "vacancy" },
  buhle_hr_engagement_v1: { kind: "records", store: "engagement" },
  buhle_hr_enps_v1: { kind: "records", store: "enps" },
  buhle_hr_training_v1: { kind: "records", store: "training" },
  buhle_hr_promotions_v1: { kind: "records", store: "promotion" },
  buhle_hr_compliance_v1: { kind: "records", store: "compliance" },
  buhle_hr_payroll_v1: { kind: "records", store: "payroll" },
  buhle_hr_salarysplit_v1: { kind: "records", store: "salary_split" },
  buhle_hr_benefitsctc_v1: { kind: "records", store: "benefits_ctc" },
  buhle_hr_benefitsutil_v1: { kind: "records", store: "benefits_util" },
  buhle_hr_requests_v1: { kind: "records", store: "hr_request" },
  buhle_hr_config_v1: { kind: "config" },
};

const cache = new Map<string, unknown>();
let snapshots: Kpi[] = [];

/** Admin-set KPI target/threshold overrides (kpi_thresholds), keyed by KPI id. */
export interface KpiThreshold {
  target: number;
  greenThreshold: number;
  amberThreshold: number;
}
let thresholds = new Map<string, KpiThreshold>();
let actions: CorrectiveAction[] = [];

/** One figure for a department KPI (Operations, Farming, Marketing, Alumni). */
export interface DeptKpiEntry {
  id: string;
  kpiId: string;
  department: Role;
  period: string;
  value: number;
  notes?: string;
}
let deptEntries: DeptKpiEntry[] = [];
const deptEntryFromRow = (r: Obj): DeptKpiEntry => ({
  id: r.id, kpiId: r.kpi_id, department: r.department, period: r.period, value: Number(r.value), notes: orUndef(r.notes),
});

function emitChange() {
  window.dispatchEvent(new Event("buhle-data-changed"));
}

// --- Hydration -------------------------------------------------------------

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return (data ?? []) as T;
}

// Tables behind the data-entry forms. Forms copy their data when they mount, so a
// change from another user is NOT pushed into the cache behind them (a save from a
// stale form would then delete the other user's rows). Instead it's flagged and the
// user applies it with refreshRemoteChanges() ("Show latest").
type FormTable = "hr_employees" | "hr_attendance" | "finance_entries" | "hr_records" | "hr_config";
// Tables only shown read-only (KPIs, thresholds, actions): updated silently.
type LiveTable = "kpi_snapshots" | "kpi_thresholds" | "corrective_actions" | "department_kpi_entries";

async function fetchFormTable(table: FormTable): Promise<[string, unknown][]> {
  if (table === "hr_records") {
    const rows = await must<Obj[]>(supabase.from("hr_records").select("store,id,data").order("id"), "hr_records");
    return Object.entries(BINDINGS)
      .filter(([, b]) => b.kind === "records")
      .map(([key, b]) => [key, rows.filter((r) => r.store === (b as RecordsBinding).store).map((r) => r.data)]);
  }
  if (table === "hr_config") {
    const rows = await must<Obj[]>(supabase.from("hr_config").select("*").eq("id", 1), "hr_config");
    // No row yet -> leave the key unset so the store seeds its default (locally, silently).
    if (!rows[0]) return [];
    return [["buhle_hr_config_v1", {
      hrTeamHeadcount: rows[0].hr_team_headcount,
      slaTargetHours: rows[0].sla_target_hours,
      underrepresentedGroupBasis: rows[0].underrepresented_group_basis,
    }]];
  }
  const [key, b] = Object.entries(BINDINGS).find(([, b]) => b.kind === "list" && b.table === table) as [string, ListBinding];
  const rows = await must<Obj[]>(supabase.from(b.table).select("*").order("id"), b.table);
  return [[key, rows.map(b.fromRow)]];
}

const LIVE_LOADERS: Record<LiveTable, () => Promise<void>> = {
  kpi_snapshots: async () => {
    const rows = await must<{ kpi: Kpi }[]>(supabase.from("kpi_snapshots").select("kpi"), "kpi_snapshots");
    snapshots = rows.map((r) => r.kpi);
  },
  kpi_thresholds: async () => {
    const rows = await must<{ kpi_id: string; target: number; green_threshold: number; amber_threshold: number }[]>(
      supabase.from("kpi_thresholds").select("kpi_id,target,green_threshold,amber_threshold"), "kpi_thresholds");
    thresholds = new Map(
      rows.map((r) => [r.kpi_id, { target: r.target, greenThreshold: r.green_threshold, amberThreshold: r.amber_threshold }]),
    );
  },
  corrective_actions: async () => {
    const rows = await must<Obj[]>(supabase.from("corrective_actions").select("*").order("id"), "corrective_actions");
    actions = rows.map(actionFromRow);
  },
  department_kpi_entries: async () => {
    const rows = await must<Obj[]>(supabase.from("department_kpi_entries").select("*").order("period"), "department_kpi_entries");
    deptEntries = rows.map(deptEntryFromRow);
  },
};

function readableFormTables(roles: Role[]): FormTable[] {
  const t: FormTable[] = [];
  if (canReadHrData(roles)) t.push("hr_employees", "hr_attendance", "hr_records", "hr_config");
  if (canReadFinanceData(roles)) t.push("finance_entries");
  return t;
}

/** Loads everything the role may read into the cache, then listens for changes made
 * by other users. Throws on network/db error. */
export async function hydrate(roles: Role[]): Promise<void> {
  clearCache();
  const formTables = readableFormTables(roles);
  await Promise.all([
    ...formTables.map((t) => fetchFormTable(t).then((entries) => entries.forEach(([k, v]) => cache.set(k, v)))),
    ...Object.values(LIVE_LOADERS).map((load) => load()),
  ]);
  subscribe([...formTables, ...(Object.keys(LIVE_LOADERS) as LiveTable[])]);
}

/** Clears all cached data and stops listening (on sign-out). */
export function clearCache(): void {
  cache.clear();
  snapshots = [];
  thresholds = new Map();
  actions = [];
  deptEntries = [];
  staleTables.clear();
  remoteTimers.forEach(clearTimeout);
  remoteTimers.clear();
  if (channel) void supabase.removeChannel(channel);
  channel = null;
}

// --- Live updates from other users (Supabase Realtime; RLS applies) ---------

let channel: ReturnType<typeof supabase.channel> | null = null;
const staleTables = new Set<FormTable>();
const remoteTimers = new Map<string, ReturnType<typeof setTimeout>>();

function subscribe(tables: (FormTable | LiveTable)[]) {
  const ch = supabase.channel(`buhle-data-${Date.now()}`);
  for (const table of tables) {
    ch.on("postgres_changes", { event: "*", schema: "public", table }, () => {
      clearTimeout(remoteTimers.get(table));
      remoteTimers.set(table, setTimeout(() => void onRemoteChange(table), 400));
    });
  }
  ch.subscribe();
  channel = ch;
}

/** JSON with sorted keys, so equal data compares equal whatever the key order. */
function stable(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.keys(val).sort().map((k) => [k, (val as Obj)[k]]))
      : val);
}
const byId = (v: unknown) => (Array.isArray(v) ? [...v].sort((a, b) => String(a.id).localeCompare(String(b.id))) : v);

async function onRemoteChange(table: FormTable | LiveTable) {
  await queue; // our own pending writes land first, so their echo compares equal
  const ch = channel;
  try {
    if (table in LIVE_LOADERS) {
      await LIVE_LOADERS[table as LiveTable]();
      if (ch === channel) emitChange();
      return;
    }
    const entries = await fetchFormTable(table as FormTable);
    if (ch !== channel) return; // signed out meanwhile
    const differs = entries.some(([k, v]) => stable(byId(cache.get(k))) !== stable(byId(v)));
    if (differs) {
      staleTables.add(table as FormTable);
      window.dispatchEvent(new Event("buhle-remote-change"));
    }
  } catch {
    // Network blip: the next change (or the next sign-in) catches up.
  }
}

export function hasRemoteChanges(): boolean {
  return staleTables.size > 0;
}

/** Applies other users' changes to the cache. Callers then remount the page so
 * forms re-read it. */
export async function refreshRemoteChanges(): Promise<void> {
  await queue;
  const tables = [...staleTables];
  staleTables.clear();
  const results = await Promise.all(tables.map((t) => fetchFormTable(t)));
  results.flat().forEach(([k, v]) => cache.set(k, v));
  emitChange();
}

function actionFromRow(r: Obj): CorrectiveAction {
  return {
    id: r.id, riskId: r.risk_id, description: r.description, owner: r.owner,
    dueDate: r.due_date, status: r.status, createdDate: r.created_date, departmentRole: r.department_role,
  };
}

export function getCorrectiveActions(): CorrectiveAction[] {
  return actions;
}

/** Changes an action's status in the database (which also records it in the audit
 * history), then updates the cache. Resolves to an error message or null. */
export async function saveActionStatus(id: string, status: ActionStatus): Promise<string | null> {
  const { data, error } = await supabase.from("corrective_actions").update({ status }).eq("id", id).select();
  if (error) return error.message;
  if (!data?.length) return "You do not have permission to update this action.";
  actions = actions.map((a) => (a.id === id ? actionFromRow(data[0]) : a));
  emitChange();
  return null;
}

/** Raises a new corrective action (always Open). Resolves to an error message or null. */
export async function createAction(a: {
  riskId: string; departmentRole: Role; description: string; owner: string; dueDate: string;
}): Promise<string | null> {
  const { data, error } = await supabase
    .from("corrective_actions")
    .insert({
      id: `act-${Date.now()}`, risk_id: a.riskId, department_role: a.departmentRole,
      description: a.description.trim(), owner: a.owner.trim(), due_date: a.dueDate, status: "Open",
    })
    .select();
  if (error) return /row-level security/i.test(error.message) ? "You can only raise actions for your own department." : error.message;
  if (data?.[0]) actions = [...actions, actionFromRow(data[0])];
  emitChange();
  return null;
}

export function getDeptKpiEntries(): DeptKpiEntry[] {
  return deptEntries;
}

/** Adds or changes a department KPI figure (one per KPI per period). Resolves to an error message or null. */
export async function saveDeptKpiEntry(e: Omit<DeptKpiEntry, "id"> & { id?: string }): Promise<string | null> {
  const row = { kpi_id: e.kpiId, department: e.department, period: e.period, value: e.value, notes: e.notes?.trim() || null, updated_at: new Date().toISOString() };
  const { data, error } = e.id
    ? await supabase.from("department_kpi_entries").update(row).eq("id", e.id).select()
    : await supabase.from("department_kpi_entries").insert(row).select();
  if (error) {
    if (/duplicate key/i.test(error.message)) return "A figure for this period already exists — edit it instead.";
    if (/row-level security/i.test(error.message)) return "You can only enter figures for your own department.";
    return error.message;
  }
  if (!data?.length) return "You can only enter figures for your own department.";
  const saved = deptEntryFromRow(data[0]);
  deptEntries = [...deptEntries.filter((x) => x.id !== saved.id), saved];
  emitChange();
  return null;
}

export async function deleteDeptKpiEntry(id: string): Promise<string | null> {
  const { data, error } = await supabase.from("department_kpi_entries").delete().eq("id", id).select();
  if (error) return error.message;
  if (!data?.length) return "You can only delete your own department's figures.";
  deptEntries = deptEntries.filter((x) => x.id !== id);
  emitChange();
  return null;
}

export function getKpiThresholds(): ReadonlyMap<string, KpiThreshold> {
  return thresholds;
}

/** Saves (or, with null, removes) an admin threshold override. Resolves to an error
 * message or null. The cache only changes once the database accepts the write. */
export async function saveKpiThreshold(kpiId: string, value: KpiThreshold | null): Promise<string | null> {
  const { error } = value
    ? await supabase.from("kpi_thresholds").upsert({
        kpi_id: kpiId,
        target: value.target,
        green_threshold: value.greenThreshold,
        amber_threshold: value.amberThreshold,
        updated_at: new Date().toISOString(),
      })
    : await supabase.from("kpi_thresholds").delete().eq("kpi_id", kpiId);
  if (error) return error.message;
  const next = new Map(thresholds);
  if (value) next.set(kpiId, value);
  else next.delete(kpiId);
  thresholds = next;
  emitChange();
  return null;
}

export function getKpiSnapshots(): Kpi[] {
  return snapshots;
}

// --- Sync (cache -> Supabase) ----------------------------------------------

let queue: Promise<void> = Promise.resolve();

async function persist(key: string, prev: unknown, next: unknown): Promise<void> {
  const b = BINDINGS[key];
  if (!b) return;
  if (b.kind === "config") {
    const c = next as Obj;
    const { error } = await supabase.from("hr_config").upsert({
      id: 1,
      hr_team_headcount: c.hrTeamHeadcount,
      sla_target_hours: c.slaTargetHours,
      underrepresented_group_basis: c.underrepresentedGroupBasis,
    });
    if (error) throw new Error(error.message);
    return;
  }
  const prevItems = (Array.isArray(prev) ? prev : []) as Obj[];
  const nextItems = (Array.isArray(next) ? next : []) as Obj[];
  const prevById = new Map(prevItems.map((i) => [i.id as string, JSON.stringify(i)]));
  const nextIds = new Set(nextItems.map((i) => i.id as string));
  const changed = nextItems.filter((i) => prevById.get(i.id) !== JSON.stringify(i));
  const removed = prevItems.map((i) => i.id as string).filter((id) => !nextIds.has(id));

  if (b.kind === "list") {
    if (changed.length) {
      const { error } = await supabase.from(b.table).upsert(changed.map(b.toRow) as never);
      if (error) throw new Error(error.message);
    }
    if (removed.length) {
      const { error } = await supabase.from(b.table).delete().in("id", removed);
      if (error) throw new Error(error.message);
    }
  } else {
    if (changed.length) {
      const rows = changed.map((i) => ({ store: b.store, id: i.id as string, data: i as Json }));
      const { error } = await supabase.from("hr_records").upsert(rows, { onConflict: "store,id" });
      if (error) throw new Error(error.message);
    }
    if (removed.length) {
      const { error } = await supabase.from("hr_records").delete().eq("store", b.store).in("id", removed);
      if (error) throw new Error(error.message);
    }
  }
}

/** Turns a database error into a sentence a user can act on. */
function friendly(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/row-level security|permission denied/i.test(msg)) return "your account no longer has permission to change this data (ask an administrator, then sign in again)";
  if (/fetch|network|Failed to/i.test(msg)) return "the database could not be reached (check your connection)";
  if (/violates check constraint|invalid input/i.test(msg)) return `the value was not accepted (${msg})`;
  return msg;
}

function enqueue(key: string, prev: unknown, next: unknown) {
  queue = queue.then(async () => {
    try {
      await persist(key, prev, next);
    } catch (err) {
      // Roll back only if nothing newer has been written since.
      if (cache.get(key) === next) {
        if (prev === undefined) cache.delete(key);
        else cache.set(key, prev);
      }
      emitChange();
      window.dispatchEvent(
        new CustomEvent("buhle-sync-error", {
          detail: `Your change could not be saved — ${friendly(err)}. It has been reverted.`,
        }),
      );
    }
  });
}

// --- Public API (unchanged signatures) --------------------------------------

export function loadJson<T>(key: string): T | null {
  return cache.has(key) ? (cache.get(key) as T) : null;
}

export function saveJson<T>(key: string, value: T): boolean {
  const prev = cache.get(key);
  cache.set(key, value);
  emitChange();
  enqueue(key, prev, value);
  return true;
}

/** Cache-only write (never synced). Used only for the first-read default of a key
 * that has no stored value, inside a render-phase lazy initializer — dispatching an
 * event or hitting the network there would be an unsafe render-phase side effect. */
export function saveJsonSilently<T>(key: string, value: T): boolean {
  cache.set(key, value);
  return true;
}

/** Empties a key, deleting its rows remotely. */
export function removeKey(key: string): void {
  const prev = cache.get(key);
  cache.delete(key);
  emitChange();
  if (BINDINGS[key]?.kind !== "config") enqueue(key, prev, []);
}
