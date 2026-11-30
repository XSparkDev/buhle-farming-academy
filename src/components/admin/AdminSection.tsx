import { useId, type ReactNode } from "react";

/**
 * One collapsible block of the Administration page. A closed section is hidden
 * rather than removed, so a half-typed form or a filter is still there when it
 * is opened again.
 */
export function AdminSection({
  title,
  note,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  note: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const bodyId = useId();
  return (
    <section>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
          className="card-surface flex w-full items-center gap-3 rounded-3xl border border-ink/10 px-5 py-4 text-left shadow-sm outline-none transition hover:border-ink/25 focus-visible:ring-2 focus-visible:ring-butter-dark"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold text-ink">{title}</span>
            <span className="text-xs text-ink-soft/50">{note}</span>
          </span>
          {count !== undefined && (
            <span className="shrink-0 rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-xs font-semibold text-ink-soft/70">
              {count}
            </span>
          )}
          <span
            aria-hidden="true"
            className={`shrink-0 text-lg leading-none text-ink-soft/60 transition-transform duration-200 ${open ? "rotate-90" : ""}`}
          >
            ›
          </span>
        </button>
      </h2>
      <div id={bodyId} hidden={!open} className="pt-3">
        {children}
      </div>
    </section>
  );
}
