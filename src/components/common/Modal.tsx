import { useId, type ReactNode } from "react";
import { useEscape } from "./useEscape";
import { useDialogFocus } from "./useDialogFocus";

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = "md",
  lockBackdrop = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** The HR submission carries six sections and needs the width; everything
   *  else keeps the original compact default. */
  size?: "md" | "lg" | "xl";
  children: ReactNode;
  /** Set while something is being edited, so a stray click outside does nothing. */
  lockBackdrop?: boolean;
}) {
  useEscape(open, onClose);
  const { ref: dialogRef, onKeyDown } = useDialogFocus(open);
  const titleId = useId();

  if (!open) return null;

  const width = { md: "max-w-lg", lg: "max-w-3xl", xl: "max-w-6xl" }[size];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        data-testid="modal-backdrop"
        aria-hidden="true"
        className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
        onClick={lockBackdrop ? undefined : onClose}
      />
      <div
        ref={dialogRef}
        onKeyDown={onKeyDown}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`outline-none card-surface relative z-10 flex max-h-[92vh] w-full ${width} flex-col rounded-3xl border border-ink/10 bg-white p-6 sm:p-8 shadow-[0_20px_60px_rgba(23,20,15,0.25)]`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-soft/50">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-soft/50 hover:bg-ink/5 hover:text-ink"
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
