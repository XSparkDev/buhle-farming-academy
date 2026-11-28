import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useCorrectiveActions } from "../../data/useCorrectiveActions";
import { computeNotifications, type Urgency } from "../../data/notifications";

const tag: Record<Urgency, { label: string; cls: string }> = {
  overdue: { label: "Overdue", cls: "bg-rose-100 text-rose-700" },
  "due-soon": { label: "Due soon", cls: "bg-amber-100 text-amber-800" },
  upcoming: { label: "Coming up", cls: "bg-ink/5 text-ink-soft/70" },
};

/** The 🔔 button: a count of what needs attention, and a panel listing it. */
export function NotificationsBell() {
  const { user } = useAuth();
  const actions = useCorrectiveActions();
  const [open, setOpen] = useState(false);
  const [, setTick] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  // Submissions are read from the data cache: recompute when it changes, and
  // every few minutes so a deadline passing while the page is open is noticed.
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    window.addEventListener("buhle-data-changed", bump);
    const timer = setInterval(bump, 5 * 60 * 1000);
    return () => {
      window.removeEventListener("buhle-data-changed", bump);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;
  const items = computeNotifications(user.roles, actions);
  const overdue = items.filter((i) => i.urgency === "overdue").length;
  const attention = items.filter((i) => i.urgency !== "upcoming").length;
  const label = attention ? `Notifications: ${attention} need${attention === 1 ? "s" : ""} attention` : "Notifications";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        className="relative flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white/80 shadow-sm hover:bg-white"
      >
        🔔
        {attention > 0 && (
          <span
            data-testid="notification-count"
            className={`absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${overdue ? "bg-rose-600" : "bg-amber-500"}`}
          >
            {attention}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-4 top-20 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[22rem] rounded-3xl border border-ink/10 bg-white p-3 shadow-[0_8px_30px_rgba(23,20,15,0.12)]"
        >
          <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft/50">Needs your attention</p>
          {items.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-ink-soft/60">You're up to date — nothing is due.</p>
          ) : (
            <ul className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <Link
                    to={n.path}
                    onClick={() => setOpen(false)}
                    className="block rounded-2xl px-2 py-2 hover:bg-ink/[0.04]"
                  >
                    <span className={`mr-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tag[n.urgency].cls}`}>
                      {tag[n.urgency].label}
                    </span>
                    <span className="text-sm font-medium text-ink">{n.title}</span>
                    <span className="mt-0.5 block text-xs text-ink-soft/60">{n.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
