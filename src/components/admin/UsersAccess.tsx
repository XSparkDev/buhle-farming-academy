import { useState, type FormEvent } from "react";
import { useAuth } from "../../auth/AuthContext";
import { canAccess, NAV_ITEMS, ROLE_LABELS } from "../../auth/permissions";
import { useDataStore } from "../../data/DataStoreContext";
import { departmentDisplayName } from "../../data/masterData";
import type { AppUser, Department, Role } from "../../types";
import { useToast } from "../common/ToastContext";
import { ConfirmDialog } from "../dashboard/ConfirmDialog";
import { FilteredTable } from "../dashboard/FilteredTable";

const ROLE_DEPARTMENT: Partial<Record<Role, Department>> = {
  executive: "Executive",
  finance: "Finance",
  operations: "Operations",
  farm: "Commercial Farming",
  hr: "Human Resources",
  marketing: "Marketing",
  alumni: "Alumni",
  business_development: "Business Development",
  business_development_marketing: "Business Development",
};

// "Department Manager" has no pages of its own, so it is not offered as a preset.
const PRESETS = (Object.keys(ROLE_LABELS) as Role[]).filter((role) => role !== "department_manager");

const roleAccess = (role: Role) => NAV_ITEMS.filter((item) => canAccess(role, item.path)).map((item) => item.path);
const accessOf = (user: AppUser) => (user.role === "admin" ? NAV_ITEMS.map((n) => n.path) : (user.access ?? roleAccess(user.role)));
const pageLabel = (path: string) => NAV_ITEMS.find((n) => n.path === path)?.label ?? path;

interface Pending {
  title: string;
  message: string;
  label: string;
  apply: () => void;
}

/** Who can open what. One list drives sign-in, navigation and route guards. */
export function UsersAccess() {
  const { users, addUser, updateUser, addAudit } = useDataStore();
  const { user: signedIn } = useAuth();
  const toast = useToast();
  const [pending, setPending] = useState<Pending | null>(null);
  // Every change is logged against the person who made it.
  const record = (summary: string) => addAudit(signedIn?.name ?? "Unknown", "user_access_updated", summary);

  const activeAdmins = users.filter((u) => u.role === "admin" && u.active !== false).length;

  function remove(user: AppUser, path: string) {
    const next = accessOf(user).filter((p) => p !== path);
    if (next.length === 0) {
      toast.error("A user needs at least one page of access.");
      return;
    }
    setPending({
      title: "Remove access?",
      message: `${user.name} will no longer be able to open ${pageLabel(path)}.`,
      label: "Remove access",
      apply: () => {
        updateUser(user.id, { access: next });
        record(`${user.name}: ${pageLabel(path)} revoked`);
      },
    });
  }

  function grant(user: AppUser, path: string) {
    const current = accessOf(user);
    if (!path || current.includes(path)) return;
    updateUser(user.id, { access: [...current, path] });
    record(`${user.name}: ${pageLabel(path)} granted`);
  }

  function deactivate(user: AppUser) {
    if (user.role === "admin" && activeAdmins <= 1) {
      toast.error("The last active administrator cannot be deactivated.");
      return;
    }
    setPending({
      title: "Deactivate user?",
      message: `${user.name} will be signed out and removed from the login list.`,
      label: "Deactivate user",
      apply: () => {
        updateUser(user.id, { active: false });
        record(`${user.name}: deactivated`);
      },
    });
  }

  function reset(user: AppUser) {
    setPending({
      title: "Reset access?",
      message: `${user.name} will go back to the pages their role normally gets.`,
      label: "Reset access",
      apply: () => {
        updateUser(user.id, { access: undefined });
        record(`${user.name}: access reset to role default`);
      },
    });
  }

  return (
    <section>
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-soft/50">
        Users &amp; Access <span className="normal-case text-ink-soft/40">- who can open each page</span>
      </h2>
      <p className="mb-3 text-xs text-ink-soft/40">
        One user list drives the login screen, navigation and route guards. Changes take effect immediately for this
        demo session. Administrators always have every page; a user needs at least one page.
      </p>
      <div className="card-surface overflow-x-auto rounded-3xl border border-ink/10 shadow-sm">
        <FilteredTable
          rows={users}
          searchLabel="Search users and access"
          textOf={(u) => `${u.name} ${u.email} ${ROLE_LABELS[u.role]}`}
          statusOf={(u) => (u.active === false ? "Deactivated" : "Active")}
        >
          {(visible) => (
            <table className="w-full min-w-[40rem] text-left text-xs">
              <thead className="border-b border-ink/10 text-[10px] uppercase tracking-wide text-ink-soft/50">
                <tr>
                  <th className="px-4 py-2 font-medium">User</th>
                  <th className="px-4 py-2 font-medium">Role</th>
                  <th className="px-4 py-2 font-medium">Access</th>
                  <th className="px-4 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((user) => {
                  const access = accessOf(user);
                  const inactive = user.active === false;
                  const missing = NAV_ITEMS.filter((item) => !access.includes(item.path));
                  return (
                    <tr key={user.id} className="border-b border-ink/5 align-top last:border-0">
                      <td className="px-4 py-3">
                        <span className="block font-medium text-ink">{user.name}</span>
                        <span className="block text-ink-soft/50">{user.email}</span>
                        {inactive && <span className="text-[10px] font-semibold uppercase text-rose-500">Deactivated</span>}
                      </td>
                      <td className="px-4 py-3 text-ink-soft/70">
                        <span className="block">{ROLE_LABELS[user.role]}</span>
                        {user.department && (
                          <span className="block text-ink-soft/40">{departmentDisplayName(user.department)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {user.role === "admin" ? (
                          <span className="text-ink-soft/60">Every page</span>
                        ) : (
                          <div className={`flex flex-wrap items-center gap-1.5 ${inactive ? "opacity-50" : ""}`}>
                            <ul aria-label={`Access for ${user.name}`} className="contents">
                              {access.map((path) => (
                                <li key={path} className="flex items-center gap-1 rounded-full border border-ink/10 bg-ink/[0.04] py-0.5 pl-2.5 pr-1 text-[11px] text-ink">
                                  {pageLabel(path)}
                                  <button
                                    type="button"
                                    disabled={inactive}
                                    aria-label={`Remove ${pageLabel(path)} access from ${user.name}`}
                                    onClick={() => remove(user, path)}
                                    className="flex h-4 w-4 items-center justify-center rounded-full text-ink-soft/60 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    ×
                                  </button>
                                </li>
                              ))}
                            </ul>
                            {missing.length > 0 && !inactive && (
                              <select
                                aria-label={`Add access for ${user.name}`}
                                value=""
                                onChange={(e) => grant(user, e.target.value)}
                                className="rounded-full border border-dashed border-ink/20 bg-white px-2 py-0.5 text-[11px] font-semibold text-ink-soft/70"
                              >
                                <option value="">+ Add access</option>
                                {missing.map((item) => (
                                  <option key={item.path} value={item.path}>
                                    {item.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {inactive ? (
                          <button
                            type="button"
                            onClick={() => {
                              updateUser(user.id, { active: true });
                              record(`${user.name}: reactivated`);
                            }}
                            className="rounded-full border border-ink/15 px-2 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5"
                          >
                            Reactivate
                          </button>
                        ) : (
                          <>
                            {user.role !== "admin" && (
                              <button
                                type="button"
                                onClick={() => reset(user)}
                                className="rounded-full border border-ink/10 px-2 py-1 text-[11px] font-semibold text-ink-soft/70 hover:bg-ink/5"
                              >
                                Reset
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deactivate(user)}
                              className="ml-1 rounded-full px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              Deactivate
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </FilteredTable>
      </div>

      <AddUserForm
        users={users}
        onAdd={(user) => {
          addUser(user);
          record(`${user.name}: user added as ${ROLE_LABELS[user.role]} with ${accessOf(user).map(pageLabel).join(", ")}`);
          toast.success(`${user.name} added`);
        }}
      />

      <p className="mt-2 text-xs text-ink-soft/40">
        Board members are not application users - Board reporting is generated from the Executive environment instead
        (see Section 4 of the discovery brief). The Board persona shown elsewhere in this demo predates that
        clarification and is kept only for demonstration purposes.
      </p>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ""}
        message={pending?.message ?? ""}
        onClose={() => setPending(null)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => {} },
          { label: pending?.label ?? "Confirm", tone: "danger", onClick: () => pending?.apply() },
        ]}
      />
    </section>
  );
}

function AddUserForm({ users, onAdd }: { users: AppUser[]; onAdd: (user: AppUser) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("marketing");
  const [access, setAccess] = useState<string[]>(() => roleAccess("marketing"));
  const [error, setError] = useState("");
  const input = "rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-butter-dark";

  function submit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (!name.trim()) return setError("Enter the person's name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setError("Enter a valid email address.");
    if (users.some((u) => u.email.toLowerCase() === address)) return setError("A user with this email already exists.");
    if (role !== "admin" && access.length === 0) return setError("Choose at least one page of access.");
    onAdd({
      id: `u-${Date.now().toString(36)}`,
      name: name.trim(),
      email: address,
      role,
      department: ROLE_DEPARTMENT[role],
      access: role === "admin" ? undefined : access,
      active: true,
    });
    setName("");
    setEmail("");
    setError("");
    setAccess(roleAccess(role));
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Add user" className="mt-4 flex flex-col gap-4 rounded-3xl border border-ink/10 bg-white/70 p-5">
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">Add user</span>
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft/60">
          Name
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft/60">
          Email
          <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft/60">
          Role preset
          <select
            className={input}
            value={role}
            onChange={(e) => {
              const next = e.target.value as Role;
              setRole(next);
              setAccess(roleAccess(next));
            }}
          >
            {PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {ROLE_LABELS[preset]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {role === "admin" ? (
        <p className="text-xs text-ink-soft/50">Administrators always have every page.</p>
      ) : (
        <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
          <legend className="mb-2 text-xs font-medium text-ink-soft/60">Access</legend>
          {NAV_ITEMS.map((item) => (
            <label key={item.path} className="flex items-center gap-1.5 text-xs text-ink">
              <input
                type="checkbox"
                checked={access.includes(item.path)}
                onChange={(e) =>
                  setAccess(e.target.checked ? [...access, item.path] : access.filter((p) => p !== item.path))
                }
              />
              {item.label}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft">
          Add user
        </button>
        {error && (
          <span role="alert" className="text-xs font-medium text-rose-600">
            {error}
          </span>
        )}
      </div>
    </form>
  );
}
