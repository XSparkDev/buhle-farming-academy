import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

// Global action-confirmation toast system (Section: "every meaningful manual
// action must provide clear visual confirmation"). One queue, one visual
// stack, one position (top-right) for the whole app - pages call
// useToast().success/error/warning/info() rather than rendering their own
// notification.

export type ToastKind = "success" | "warning" | "error" | "info";

/** One button on a confirmation, such as Undo. */
export interface ToastAction {
  label: string;
  onClick: () => void;
  /** How long the button stays available. */
  durationMs?: number;
}

interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
}

interface ToastContextValue {
  /** Returns the toast's id, for dismiss. */
  success: (message: string, action?: ToastAction) => string;
  /** Takes a toast away early, e.g. when its Undo no longer applies. */
  dismiss: (id: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const MAX_VISIBLE = 4;
// Success/info are informational and should clear themselves quickly;
// warning/error stay a little longer since they matter more.
const DURATION: Record<ToastKind, number> = {
  success: 3500,
  info: 3500,
  warning: 5000,
  error: 5000,
};

/** Long enough to read the message and still reach its button. */
const ACTION_DURATION = 10000;

const kindStyles: Record<ToastKind, string> = {
  success: "bg-emerald-600 text-white border-emerald-700",
  warning: "bg-butter text-ink border-butter-dark",
  error: "bg-ink text-butter border-ink",
  info: "bg-white text-ink-soft border-ink/15",
};

const kindIcon: Record<ToastKind, string> = {
  success: "✓",
  warning: "⚠",
  error: "⚠",
  info: "•",
};

const kindRole: Record<ToastKind, "status" | "alert"> = {
  success: "status",
  info: "status",
  warning: "alert",
  error: "alert",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  /** Where focus was before it moved onto a confirmation. */
  const cameFrom = useRef<HTMLElement | null>(null);

  const dismiss = useCallback((id: string) => {
    // A confirmation that goes while it holds focus hands focus back, however
    // it goes: Undo, its close button, or running out of time.
    const holder = document.querySelector(`[data-toast-id="${id}"]`);
    if (holder?.contains(document.activeElement)) {
      const back = cameFrom.current;
      setTimeout(() => {
        const usable = back?.isConnected && !back.matches(":disabled");
        (usable ? back : document.querySelector<HTMLElement>('[role="dialog"]'))?.focus();
      }, 0);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (kind: ToastKind, message: string, action?: ToastAction) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, kind, message, action }].slice(-MAX_VISIBLE));
      const timer = setTimeout(() => dismiss(id), action ? action.durationMs ?? ACTION_DURATION : DURATION[kind]);
      timers.current.set(id, timer);
      return id;
    },
    [dismiss]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (message, action) => push("success", message, action),
      dismiss,
      error: (message) => push("error", message),
      warning: (message) => push("warning", message),
      info: (message) => push("info", message),
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Above every dialog (z-50), so a confirmation raised inside one is seen. */}
      <div
        data-toast-region
        onFocus={(event) => {
          const from = event.relatedTarget as HTMLElement | null;
          if (from && !event.currentTarget.contains(from)) cameFrom.current = from;
        }}
        className="pointer-events-none fixed top-4 right-4 z-[100] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            data-toast-id={t.id}
            role={kindRole[t.kind]}
            aria-live={t.kind === "error" || t.kind === "warning" ? "assertive" : "polite"}
            className={`pointer-events-auto flex max-w-sm items-start gap-2 rounded-2xl border px-4 py-3 shadow-lg ${kindStyles[t.kind]}`}
          >
            <span className="text-sm">{kindIcon[t.kind]}</span>
            <p className="text-xs font-medium leading-snug">{t.message}</p>
            {t.action && (
              <button
                type="button"
                data-toast-action
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
                className="shrink-0 rounded-full border border-current px-2.5 py-0.5 text-xs font-bold hover:bg-white/15"
              >
                {t.action.label}
              </button>
            )}
            <button
              onClick={() => dismiss(t.id)}
              className="ml-1 shrink-0 opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
