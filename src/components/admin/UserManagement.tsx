import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";
import type { Database } from "../../lib/database.types";
import { useAuth } from "../../auth/AuthContext";
import { ConfirmDialog } from "../dashboard/ConfirmDialog";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];

// Department roles a user can be allocated to (profiles.departments).
const DEPARTMENTS = [
  { id: "finance", name: "Finance" },
  { id: "operations", name: "Operations" },
  { id: "farm", name: "Farmer Support" },
  { id: "hr", name: "Human Resources" },
  { id: "marketing", name: "Marketing" },
  { id: "alumni", name: "Training & Alumni" },
  { id: "business_development", name: "Business Development" },
] as const;
const DEPT_IDS: string[] = DEPARTMENTS.map((d) => d.id);
const deptName = (id: string) => DEPARTMENTS.find((d) => d.id === id)?.name ?? id;

// What the admin picks. "staff" is stored as role = the first department chosen.
type Level = "board" | "executive" | "staff" | "department_manager" | "admin";
const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: "staff", label: "Department staff", hint: "Sees and edits only the departments ticked below." },
  { id: "department_manager", label: "Department manager", hint: "Same access as staff for the departments ticked below." },
  { id: "executive", label: "Executive", hint: "Sees every department; edits corrective actions." },
  { id: "board", label: "Board member", hint: "Read-only summary; no staff or finance records." },
  { id: "admin", label: "Administrator", hint: "Full access, including users and KPI thresholds." },
];
const usesDepartments = (level: Level) => level === "staff" || level === "department_manager";

function levelOf(p: Profile): Level | "" {
  if (!p.role) return "";
  if (DEPT_IDS.includes(p.role)) return "staff";
  return p.role as Level;
}

const levelName = (level: Level | "") => LEVELS.find((l) => l.id === level)?.label ?? "No access";

/** Whether moving from one access level to another takes anything away. */
function losesAccess(from: Level | "", to: Level): boolean {
  if (!from || from === to || to === "admin") return false;
  if (from === "admin" || from === "executive") return true;
  // Staff and managers see the same pages; a Board member sees no department.
  return to === "board";
}

interface Revocation {
  title: string;
  message: string;
  apply: () => void;
}

/** Turns the admin's choices into the profile columns. Null = choices are incomplete. */
function toProfile(level: Level, departments: string[]) {
  const depts = DEPT_IDS.filter((d) => departments.includes(d)); // stable order, no unknowns
  if (!usesDepartments(level)) return { role: level, departments: [] as string[], department: null };
  if (depts.length === 0) return null;
  return {
    role: level === "staff" ? depts[0] : level,
    departments: depts,
    department: depts.map(deptName).join(", "),
  };
}

type Credential = { email: string; password: string; kind: "created" | "reset" };

/** supabase-js wraps non-2xx function responses; pull the function's own message out. */
async function functionError(error: Error): Promise<string> {
  try {
    const body = await (error as { context?: Response }).context?.json();
    if (body?.error) return body.error as string;
  } catch {
    /* keep the generic message */
  }
  return error.message;
}

/** Until migration 0011 has run, the database refuses Business Development. */
const friendly = (message: string) =>
  /check constraint|unknown department/i.test(message)
    ? "The database does not accept Business Development yet. Run supabase/migrations/0011_business_development.sql and redeploy the admin-create-user function."
    : message;

function TempPasswordNotice({ credential, onDone }: { credential: Credential; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="rounded-3xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
      <p className="font-semibold">
        {credential.kind === "created" ? "User created" : "Password reset"}: {credential.email}
      </p>
      <p className="mt-1">
        Temporary password:{" "}
        <code data-allow-copy className="rounded bg-white px-2 py-0.5 font-mono text-base tracking-wide text-ink" data-testid="temp-password">
          {credential.password}
        </code>{" "}
        <button
          type="button"
          className="ml-1 rounded-full border border-emerald-400 bg-white px-3 py-0.5 text-xs font-medium"
          onClick={() => navigator.clipboard?.writeText(credential.password).then(() => setCopied(true))}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </p>
      <p className="mt-2 text-xs text-emerald-800">
        Give this to them privately. It is shown only once — if it is lost, use “Reset password” on their row to get a
        new one.
        {credential.kind === "reset" && " Their old password no longer works."} They will be asked to choose their own
        password when they first sign in.
      </p>
      <button type="button" className="mt-2 text-xs underline" onClick={onDone}>
        Done
      </button>
    </div>
  );
}

export function UserManagement() {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [credential, setCredential] = useState<Credential | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Revocation | null>(null);

  useEffect(() => {
    supabase.from("profiles").select("*").order("name").then(({ data, error }) => {
      if (error) setError(error.message);
      else setProfiles(data ?? []);
    });
  }, []);

  const replace = (p: Profile) =>
    setProfiles((prev) => {
      const next = prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [...prev, p];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });

  return (
    <div className="flex flex-col gap-4">
      {removed && (
        <p role="status" className="rounded-3xl border border-ink/10 bg-white px-4 py-3 text-sm text-ink">
          Removed {removed}. They can no longer sign in.{" "}
          <button type="button" className="text-xs underline" onClick={() => setRemoved(null)}>Done</button>
        </p>
      )}
      {credential && <TempPasswordNotice key={credential.password} credential={credential} onDone={() => setCredential(null)} />}
      <AddUserForm
        onCreated={(p, password) => {
          replace(p);
          setCredential({ email: p.email, password, kind: "created" });
        }}
        onOpen={() => setCredential(null)}
      />
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      <div className="card-surface overflow-x-auto rounded-3xl border border-ink/10 shadow-sm">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/[0.03] text-xs uppercase text-ink-soft/40">
            <tr>
              <th className="px-4 py-2.5 font-medium">Name</th>
              <th className="px-4 py-2.5 font-medium">Email</th>
              <th className="px-4 py-2.5 font-medium">Access level</th>
              <th className="px-4 py-2.5 font-medium">Departments</th>
              <th className="px-4 py-2.5 font-medium"><span className="sr-only">Manage</span></th>
            </tr>
          </thead>
          <tbody>
            {profiles.map((p) => (
              <UserRow
                key={p.id}
                profile={p}
                isSelf={p.id === user?.id}
                onSaved={replace}
                onReset={(password) => {
                  setRemoved(null);
                  setCredential({ email: p.email, password, kind: "reset" });
                  replace({ ...p, must_change_password: true });
                }}
                onAsk={setRevoking}
                onRemoved={() => {
                  setCredential(null);
                  setRemoved(p.email);
                  setProfiles((prev) => prev.filter((x) => x.id !== p.id));
                }}
              />
            ))}
          </tbody>
        </table>
      </div>
      {/* Outside the table's card, whose blur would trap the dialog inside it. */}
      <ConfirmDialog
        open={revoking !== null}
        title={revoking?.title ?? ""}
        message={revoking?.message ?? ""}
        onClose={() => setRevoking(null)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => {} },
          { label: "Yes, remove access", tone: "danger", onClick: () => revoking?.apply() },
        ]}
      />
    </div>
  );
}

function DepartmentPicker({
  value,
  onChange,
  disabled,
  label,
  removable = false,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  label: string;
  /** Granted departments are tags with a cross, to show they can be taken away. */
  removable?: boolean;
}) {
  return (
    <fieldset className="flex flex-wrap gap-1.5" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      {DEPARTMENTS.map((d) => {
        const on = value.includes(d.id);
        return (
          <label
            key={d.id}
            className={`cursor-pointer select-none rounded-full border px-2.5 py-1 text-xs transition ${
              on ? "border-ink bg-ink text-white" : "border-ink/15 bg-white text-ink-soft/70 hover:border-ink/40"
            } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={on}
              onChange={() => onChange(on ? value.filter((x) => x !== d.id) : [...value, d.id])}
            />
            {d.name}
            {removable && on && !disabled && (
              <span aria-hidden="true" className="ml-1.5 font-bold text-white/70">
                ×
              </span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}

function UserRow({
  profile,
  isSelf,
  onSaved,
  onReset,
  onRemoved,
  onAsk,
}: {
  profile: Profile;
  /** Asks before a change that takes access away. */
  onAsk: (question: Revocation) => void;
  isSelf: boolean;
  onSaved: (p: Profile) => void;
  onReset: (password: string) => void;
  onRemoved: () => void;
}) {
  // Which confirmation is showing in the Manage cell, and whether it is running.
  const [confirm, setConfirm] = useState<"reset" | "remove" | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A department level picked for someone with no departments yet: nothing is
  // saved until at least one department is ticked.
  const [pendingLevel, setPendingLevel] = useState<Level | null>(null);
  const savedLevel = levelOf(profile);
  const level = pendingLevel ?? savedLevel;
  const departments = profile.departments ?? [];

  async function save(nextLevel: Level, nextDepts: string[]) {
    const values = toProfile(nextLevel, nextDepts);
    if (!values) {
      setError("Tick at least one department.");
      return;
    }
    setSaving(true);
    setError(null);
    const { data, error } = await supabase.from("profiles").update(values).eq("id", profile.id).select().single();
    setSaving(false);
    if (error) return setError(friendly(error.message));
    setPendingLevel(null);
    onSaved(data);
  }

  function changeLevel(next: Level) {
    if (usesDepartments(next) && departments.length === 0) {
      setPendingLevel(next);
      setError("Now tick at least one department to save this change.");
      return;
    }
    const who = profile.name || profile.email;
    if (losesAccess(savedLevel, next)) {
      onAsk({
        title: "Remove access?",
        message: `${who} will change from ${levelName(savedLevel)} to ${levelName(next)} and lose some of what they can open.`,
        apply: () => void save(next, departments),
      });
      return;
    }
    void save(next, departments);
  }

  function changeDepartments(next: string[]) {
    const nextLevel = level === "" ? "staff" : level;
    const removed = departments.filter((id) => !next.includes(id));
    // With none left nothing can be saved, and save() says so.
    if (removed.length === 0 || !toProfile(nextLevel, next)) {
      void save(nextLevel, next);
      return;
    }
    onAsk({
      title: "Remove access?",
      message: `${profile.name || profile.email} will no longer be able to open ${removed.map(deptName).join(", ")}.`,
      apply: () => void save(nextLevel, next),
    });
  }

  async function run(action: "reset-password" | "delete-user") {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.functions.invoke<{ tempPassword?: string; deleted?: boolean }>(
      "admin-create-user",
      { body: { action, userId: profile.id } },
    );
    setBusy(false);
    setConfirm(null);
    if (error) return setError(friendly(await functionError(error)));
    if (action === "delete-user") return data?.deleted ? onRemoved() : setError("Could not remove the user.");
    if (!data?.tempPassword) return setError("Could not reset the password.");
    onReset(data.tempPassword);
  }

  const locked = isSelf || saving;
  const showPicker = level === "" || usesDepartments(level);
  return (
    <tr className="border-b border-ink/5 align-top last:border-0">
      <td className="px-4 py-2 text-ink">
        {profile.name || "—"}
        {profile.must_change_password && (
          <span className="ml-2 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-900">
            Temporary password
          </span>
        )}
        {error && <p role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
      </td>
      <td className="px-4 py-2 text-ink-soft/50">{profile.email}</td>
      <td className="px-4 py-2">
        <select
          aria-label={`Access level for ${profile.email}`}
          className="rounded-full border border-ink/10 bg-white px-3 py-1 text-ink-soft/80 disabled:opacity-50"
          value={level}
          disabled={locked}
          title={isSelf ? "You cannot change your own access" : undefined}
          onChange={(e) => changeLevel(e.target.value as Level)}
        >
          {level === "" && <option value="">No access</option>}
          {LEVELS.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </select>
        {pendingLevel && (
          <button
            type="button"
            className="ml-2 text-xs text-ink-soft/60 underline"
            onClick={() => {
              setPendingLevel(null);
              setError(null);
            }}
          >
            Cancel
          </button>
        )}
      </td>
      <td className="min-w-[17rem] px-4 py-2">
        {showPicker ? (
          <DepartmentPicker
            label={`Departments for ${profile.email}`}
            value={departments}
            disabled={locked}
            removable
            onChange={changeDepartments}
          />
        ) : (
          <span className="text-xs text-ink-soft/50">{level === "board" ? "Summary only" : "All departments"}</span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-2 text-xs">
        {isSelf ? null : confirm ? (
          <>
            <span className="mr-2 text-ink-soft/70">{confirm === "reset" ? "New password?" : "Remove for good?"}</span>
            <button
              type="button"
              disabled={busy}
              className="rounded-full bg-rose-700 px-3 py-1 font-medium text-white disabled:opacity-40"
              onClick={() => run(confirm === "reset" ? "reset-password" : "delete-user")}
            >
              {busy ? "Working…" : confirm === "reset" ? "Yes, reset" : "Yes, remove"}
            </button>
            <button type="button" className="ml-2 text-ink-soft/60 underline" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label={`Reset password for ${profile.email}`}
              className="text-ink-soft/60 underline"
              onClick={() => setConfirm("reset")}
            >
              Reset password
            </button>
            <button
              type="button"
              aria-label={`Remove ${profile.email}`}
              className="ml-3 text-rose-700 underline"
              onClick={() => setConfirm("remove")}
            >
              Remove
            </button>
          </>
        )}
      </td>
    </tr>
  );
}

function AddUserForm({ onCreated, onOpen }: { onCreated: (p: Profile, password: string) => void; onOpen: () => void }) {
  // Which button opened the form; null while it is closed.
  const [open, setOpen] = useState<"user" | "admin" | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [level, setLevel] = useState<Level>("staff");
  const [departments, setDepartments] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function start(kind: "user" | "admin") {
    setLevel(kind === "admin" ? "admin" : "staff");
    setError(null);
    setOpen(kind);
    onOpen();
  }

  function reset() {
    setName("");
    setEmail("");
    setLevel("staff");
    setDepartments([]);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Enter the person's name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address.");
    const values = toProfile(level, departments);
    if (!values) return setError("Tick at least one department.");

    setSaving(true);
    const { data, error } = await supabase.functions.invoke<{ profile: Profile; tempPassword: string; error?: string }>(
      "admin-create-user",
      { body: { name: name.trim(), email: email.trim(), role: values.role, departments: values.departments } },
    );
    setSaving(false);
    if (error) return setError(friendly(await functionError(error)));
    if (!data?.profile) return setError(data?.error ?? "Could not create the user.");
    onCreated(data.profile, data.tempPassword);
    reset();
    setOpen(null);
  }

  return (
    <div className="flex flex-col gap-3">
      {!open ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white"
            onClick={() => start("user")}
          >
            + Add user
          </button>
          <button
            type="button"
            className="rounded-full border border-ink/20 bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-ink/5"
            onClick={() => start("admin")}
          >
            + Add administrator
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="card-surface flex flex-col gap-4 rounded-3xl border border-ink/10 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-ink">
            {level === "admin" ? "Add an administrator" : "Add a user"}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs text-ink-soft/70">
              Full name
              <input
                className="rounded-full border border-ink/10 bg-white px-3 py-2 text-sm text-ink"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-ink-soft/70">
              Email
              <input
                type="email"
                className="rounded-full border border-ink/10 bg-white px-3 py-2 text-sm text-ink"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs text-ink-soft/70">
            Access level
            <select
              className="w-full rounded-full border border-ink/10 bg-white px-3 py-2 text-sm text-ink sm:w-72"
              value={level}
              onChange={(e) => setLevel(e.target.value as Level)}
            >
              {LEVELS.map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </select>
            <span>{LEVELS.find((l) => l.id === level)?.hint}</span>
          </label>
          {usesDepartments(level) && (
            <div className="flex flex-col gap-1.5 text-xs text-ink-soft/70">
              <span>Departments ({departments.length} selected) — tick as many as they work in</span>
              <DepartmentPicker
                label="Departments"
                value={departments}
                onChange={(next) => {
                  setDepartments(next);
                  setError(null);
                }}
              />
            </div>
          )}
          {level === "admin" && (
            <p className="rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Administrators can add, change and remove users, including other administrators. Only give this to
              people you trust.
            </p>
          )}
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
              {saving ? "Creating…" : level === "admin" ? "Create administrator" : "Create user"}
            </button>
            <button
              type="button"
              className="px-2 text-sm text-ink-soft/60 underline"
              onClick={() => {
                reset();
                setOpen(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
