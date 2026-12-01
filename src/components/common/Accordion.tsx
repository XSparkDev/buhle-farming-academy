import { useId, useState, type ReactNode } from "react";

/** One-open-at-a-time accordion. Header is a real button with aria-expanded
 *  and aria-controls; animation is disabled by the reduced-motion CSS. */
export function AccordionGroup({
  items,
  defaultOpen,
}: {
  items: { id: string; title: string; summary: string; detail: ReactNode }[];
  defaultOpen?: string;
}) {
  const [open, setOpen] = useState<string | null>(defaultOpen ?? null);
  return (
    <div className="flex flex-col gap-3">
      {items.map((item) => (
        <AccordionItem
          key={item.id}
          {...item}
          expanded={open === item.id}
          onToggle={() => setOpen((prev) => (prev === item.id ? null : item.id))}
        />
      ))}
    </div>
  );
}

export function AccordionItem({
  id,
  title,
  summary,
  detail,
  expanded,
  onToggle,
  tone = "light",
  keepMounted = false,
}: {
  id?: string;
  title: string;
  summary: string;
  detail: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  /** "dark" is the Early Warning preview: a dark card with the summary as a chip,
   *  leaving room at the right for the pin button. */
  tone?: "light" | "dark";
  /** Hide the body instead of removing it, so aria-controls always resolves. */
  keepMounted?: boolean;
}) {
  const bodyId = useId();
  const dark = tone === "dark";
  return (
    <section
      id={id}
      className={
        dark
          ? "overflow-hidden rounded-2xl bg-ink text-white"
          : "card-surface overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-sm"
      }
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={bodyId}
        aria-label={`${expanded ? "Collapse" : "Expand"} ${title}`}
        aria-describedby={dark ? `${bodyId}-summary` : undefined}
        onClick={onToggle}
        className={`flex w-full justify-between gap-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-butter-dark ${
          dark ? "min-h-[3.25rem] items-center rounded-2xl py-3 pl-4 pr-14 focus-visible:ring-inset" : "items-start rounded-3xl px-5 py-4"
        }`}
      >
        <span className={`flex min-w-0 ${dark ? "flex-wrap items-center gap-x-3 gap-y-1" : "flex-col gap-1"}`}>
          <span className={dark ? "text-xs font-semibold uppercase tracking-wide text-white/60" : "text-sm font-semibold text-ink"}>
            {title}
          </span>
          <span
            id={`${bodyId}-summary`}
            data-testid={dark ? "preview-summary" : undefined}
            className={dark ? "rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/90" : "truncate text-xs text-ink-soft/60"}
          >
            {summary}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-200 ${dark ? "text-lg leading-none text-white/70" : "mt-1 text-ink-soft/50"} ${expanded ? "rotate-90" : ""}`}
        >
          ›
        </span>
      </button>
      {(expanded || keepMounted) && (
        <div
          id={bodyId}
          hidden={!expanded}
          className={`accordion-panel border-t ${dark ? "border-white/10 px-4 pb-4 pt-3" : "border-ink/5 px-5 py-4"}`}
        >
          {detail}
        </div>
      )}
    </section>
  );
}
