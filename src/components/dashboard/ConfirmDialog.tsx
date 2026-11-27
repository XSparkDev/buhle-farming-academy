import { useEffect, useRef, useState, type ReactNode } from "react";

export interface ConfirmAction {
  label: string;
  onClick: () => void;
  tone?: "primary" | "danger" | "quiet";
  disabled?: boolean;
}

/** Accessible confirmation dialog: labelled, modal, Escape closes, focus is
 *  trapped inside and returned to the element that opened it. */
export function ConfirmDialog({
  open,
  title,
  message,
  actions,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  actions: ConfirmAction[];
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    firstRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], input, select, textarea")
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/20" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className="card-surface relative z-10 w-full max-w-sm rounded-3xl border border-ink/10 bg-white p-6 shadow-lg"
      >
        <h2 id="confirm-title" className="text-base font-semibold text-ink">
          {title}
        </h2>
        <p id="confirm-message" className="mt-2 text-sm leading-relaxed text-ink-soft/70">
          {message}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {actions.map((action, index) => (
            <button
              key={action.label}
              ref={index === 0 ? firstRef : undefined}
              type="button"
              disabled={action.disabled}
              onClick={() => {
                action.onClick();
                onClose();
              }}
              className={`rounded-full px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                action.tone === "danger"
                  ? "border border-ink/15 bg-white text-rose-600 hover:bg-rose-50"
                  : action.tone === "quiet"
                    ? "border border-ink/10 text-ink-soft/70 hover:bg-ink/5"
                    : "bg-ink text-butter hover:bg-ink-soft"
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * A remove control that never acts immediately: the user is always told what
 * they are removing and given Cancel / Remove. Used by every repeating row,
 * nested editor and admin list so no part of the app has a one-click delete.
 */
export function ConfirmRemoveButton({
  label,
  name,
  onConfirm,
  className = "rounded-full px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50",
  ariaLabel,
  children,
}: {
  label: string;
  name?: string;
  onConfirm: () => void;
  className?: string;
  ariaLabel?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const subject = name || label.replace(/^Remove\s+/i, "") || "this record";
  return (
    <>
      <button type="button" aria-label={ariaLabel ?? label} className={className} onClick={() => setOpen(true)}>
        {children ?? label}
      </button>
      <ConfirmDialog
        open={open}
        title="Remove from list?"
        message={`${subject.charAt(0).toUpperCase()}${subject.slice(1)} will be removed.`}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => {} },
          { label: "Remove", tone: "danger", onClick: onConfirm },
        ]}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
