import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { BuiltByBadge } from "../components/common/BuiltByBadge";
import { PasswordInput } from "../components/common/PasswordInput";
import { BUILD_VERSION } from "../data/version";
import buhleWordmark from "../assets/buhle-wordmark.png";

const INPUT =
  "rounded-full border border-ink/10 bg-white/70 px-4 py-2.5 text-sm text-ink placeholder:text-ink-soft/30 outline-none focus:border-butter-dark";

export function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const message = (await signIn?.(email, password)) ?? null;
    // On success the app moves on; only a failure comes back to this form.
    if (message) {
      setError(message === "Invalid login credentials" ? "Incorrect email or password." : message);
      setSubmitting(false);
    }
  }

  return (
    <div className="app-gradient-bg flex min-h-screen items-center justify-center px-4 py-8">
      <div className="card-surface w-full max-w-md rounded-3xl border border-ink/10 p-8 shadow-[0_8px_30px_rgba(23,20,15,0.08)]">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src={buhleWordmark} alt="Buhle Farmers' Academy" className="mb-3 h-14 w-auto" />
          <h1 className="sr-only">Buhle Farmers Academy</h1>
          <p className="text-sm text-ink-soft/60">Integrated Business Dashboard &amp; Early Warning System</p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-left">
            <span className="text-xs font-medium text-ink-soft/60">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="name@buhlefarmersacademy.co.za"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT}
            />
          </label>
          <div className="flex flex-col gap-1 text-left">
            <label htmlFor="password" className="text-xs font-medium text-ink-soft/60">Password</label>
            <PasswordInput
              id="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={INPUT}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="mt-1 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-butter hover:bg-ink-soft disabled:opacity-60"
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-3 rounded-2xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </p>
        )}

        <p className="mt-5 text-center text-[11px] text-ink-soft/30">Build v{BUILD_VERSION}</p>
      </div>
      <BuiltByBadge />
    </div>
  );
}
