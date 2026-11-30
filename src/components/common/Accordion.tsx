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
}: {
  id: string;
  title: string;
  summary: string;
  detail: ReactNode;
  expanded: boolean;
  onToggle: () => void;
}) {
  const bodyId = useId();
  return (
    <section id={id} className="card-surface overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-sm">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={bodyId}
        aria-label={`${expanded ? "Collapse" : "Expand"} ${title}`}
        onClick={onToggle}
        className="flex w-full items-start justify-between gap-4 rounded-3xl px-5 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-sm font-semibold text-ink">{title}</span>
          <span className="truncate text-xs text-ink-soft/60">{summary}</span>
        </span>
        <span aria-hidden="true" className={`mt-1 text-ink-soft/50 transition-transform duration-200 ${expanded ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>
      {expanded && (
        <div id={bodyId} className="accordion-panel border-t border-ink/5 px-5 py-4">
          {detail}
        </div>
      )}
    </section>
  );
}
