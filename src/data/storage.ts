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
import type { Kpi, Role } from "../types";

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

function emitChange() {
  window.dispatchEvent(new Event("buhle-data-changed"));
}

// --- Hydration -------------------------------------------------------------

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return (data ?? []) as T;
}

/** Loads everything the role may read into the cache. Throws on network/db error. */
export async function hydrate(role: Role): Promise<void> {
  cache.clear();
  snapshots = [];
  thresholds = new Map();
  const readHr = canReadHrData(role);
  const readFin = canReadFinanceData(role);

  const tasks: Promise<void>[] = [];
  const loadList = (key: string, b: ListBinding) =>
    must<Obj[]>(supabase.from(b.table).select("*").order("id"), b.table).then((rows) => {
      cache.set(key, rows.map(b.fromRow));
    });

  for (const [key, b] of Object.entries(BINDINGS)) {
    if (b.kind === "list") {
      if ((b.group === "hr" && readHr) || (b.group === "finance" && readFin)) tasks.push(loadList(key, b));
    }
  }
  if (readHr) {
    tasks.push(
      must<{ store: string; id: string; data: Obj }[]>(supabase.from("hr_records").select("store,id,data"), "hr_records").then((rows) => {
        for (const [key, b] of Object.entries(BINDINGS)) {
          if (b.kind === "records") cache.set(key, rows.filter((r) => r.store === b.store).map((r) => r.data));
        }
      }),
    );
    tasks.push(
      must<Obj[]>(supabase.from("hr_config").select("*").eq("id", 1), "hr_config").then((rows) => {
        // No row yet -> leave the key unset so the store seeds its default (locally, silently).
        if (rows[0]) {
          cache.set("buhle_hr_config_v1", {
            hrTeamHeadcount: rows[0].hr_team_headcount,
            slaTargetHours: rows[0].sla_target_hours,
            underrepresentedGroupBasis: rows[0].underrepresented_group_basis,
          });
        }
      }),
    );
  }
  tasks.push(
    must<{ kpi: Kpi }[]>(supabase.from("kpi_snapshots").select("kpi"), "kpi_snapshots").then((rows) => {
      snapshots = rows.map((r) => r.kpi);
    }),
  );
  tasks.push(
    must<{ kpi_id: string; target: number; green_threshold: number; amber_threshold: number }[]>(
      supabase.from("kpi_thresholds").select("kpi_id,target,green_threshold,amber_threshold"),
      "kpi_thresholds",
    ).then((rows) => {
      thresholds = new Map(
        rows.map((r) => [r.kpi_id, { target: r.target, greenThreshold: r.green_threshold, amberThreshold: r.amber_threshold }]),
      );
    }),
  );
  await Promise.all(tasks);
}

/** Clears all cached data (on sign-out). */
export function clearCache(): void {
  cache.clear();
  snapshots = [];
  thresholds = new Map();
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
          detail: `Your change could not be saved (${err instanceof Error ? err.message : "unknown error"}). It has been reverted.`,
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
