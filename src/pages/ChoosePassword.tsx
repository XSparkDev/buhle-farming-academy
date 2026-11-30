import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { PasswordInput } from "../components/common/PasswordInput";
import buhleWordmark from "../assets/buhle-wordmark.png";

const MIN_LENGTH = 10;
const inputClass =
  "rounded-2xl border border-ink/10 bg-white/70 px-4 py-2.5 text-sm text-ink placeholder:text-ink-soft/30 outline-none focus:border-butter-dark";

/** Shown instead of the app when the account still has a temporary password
 * (new user, or reset by an administrator). */
export function ChoosePassword() {
  const { user, changePassword, logout } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`);
    if (password !== confirm) return setError("The two passwords do not match.");
    setSaving(true);
    const err = (await changePassword?.(password)) ?? null;
    // On success the app shows the dashboard; only reset state on failure.
    if (err) {
      setError(/different from the old/i.test(err) ? "Choose a password different from your temporary one." : err);
      setSaving(false);
    }
  }

  return (
    <div className="app-gradient-bg flex min-h-screen items-center justify-center px-4 py-8">
      <div className="card-surface w-full max-w-md rounded-3xl border border-ink/10 p-8 shadow-[0_8px_30px_rgba(23,20,15,0.08)]">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src={buhleWordmark} alt="Buhle Farmers' Academy" className="mb-3 h-14 w-auto" />
          <h1 className="text-lg font-semibold text-ink">Choose your password</h1>
          <p className="mt-1 text-sm text-ink-soft/60">
            Welcome{user?.name ? `, ${user.name}` : ""}. You signed in with a temporary password — choose your own to
            continue.
          </p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <input type="email" value={user?.email ?? ""} autoComplete="username" readOnly hidden />
          <div className="flex flex-col gap-1 text-left">
            <label htmlFor="new-password" className="text-xs font-medium text-ink-soft/60">New password</label>
            <PasswordInput
              id="new-password"
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
            <span className="text-[11px] text-ink-soft/50">At least {MIN_LENGTH} characters.</span>
          </div>
          <div className="flex flex-col gap-1 text-left">
            <label htmlFor="confirm-password" className="text-xs font-medium text-ink-soft/60">Type it again</label>
            <PasswordInput
              id="confirm-password"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="mt-1 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-butter hover:bg-ink-soft disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save and continue"}
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-3 rounded-2xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </p>
        )}

        <button type="button" onClick={logout} className="mt-5 w-full text-center text-xs text-ink-soft/60 underline">
          Sign out
        </button>
      </div>
    </div>
  );
}
