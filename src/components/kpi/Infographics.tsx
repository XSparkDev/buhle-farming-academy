/** Small inline-SVG/div infographics. Every visual has a text alternative. */
import { progressTone, type ProgressKind } from "./progressTone";

export function FunnelChart({ steps }: { steps: { label: string; value: number }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <div role="img" aria-label={steps.map((s) => `${s.label}: ${s.value}`).join(", ")} className="flex flex-col gap-1.5">
      {steps.map((step, i) => (
        <div key={step.label} className="flex items-center gap-2">
          <span className="w-24 shrink-0 truncate text-[11px] text-ink-soft/60">{step.label}</span>
          <div className="h-4 rounded-full bg-ink/5" style={{ width: `${Math.max(8, (step.value / max) * 70)}%` }}>
            <div className="h-4 rounded-full bg-butter/70" />
          </div>
          <span className="text-[11px] font-semibold text-ink">{step.value}</span>
          {i > 0 && steps[i - 1].value > 0 && (
            <span className="text-[10px] text-ink-soft/40">
              {Math.round((step.value / steps[i - 1].value) * 100)}%
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export function BarList({ items, title }: { items: { label: string; value: number }[]; title: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div role="img" aria-label={`${title}: ${items.map((i) => `${i.label} ${i.value}`).join(", ")}`} className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">{title}</span>
      {items.length === 0 && <span className="text-xs text-ink-soft/40">No data yet.</span>}
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2">
          <span className="w-28 shrink-0 truncate text-[11px] text-ink-soft/60">{item.label}</span>
          <div className="h-3 flex-1 rounded-full bg-ink/5">
            <div className="h-3 rounded-full bg-ink/40" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right text-[11px] font-semibold text-ink">{item.value}</span>
        </div>
      ))}
    </div>
  );
}

export function DonutChart({ slices, title }: { slices: { label: string; value: number; colour?: string }[]; title: string }) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const colours = ["#f4c744", "#2f2b22", "#8fa6a0", "#d98a6a", "#b9b1a2", "#6d8f5a", "#7c6aa6", "#c75d6c"];
  const offsets: number[] = [];
  let running = 0;
  slices.forEach((slice) => {
    offsets.push(running);
    running += total > 0 ? (slice.value / total) * 100 : 0;
  });
  return (
    <div role="img" aria-label={`${title}: ${slices.map((s) => `${s.label} ${s.value}`).join(", ")}`} className="flex flex-wrap items-center gap-4">
      <svg width="80" height="80" viewBox="0 0 42 42" aria-hidden="true">
        <circle cx="21" cy="21" r="15.9" fill="none" stroke="#eee7d7" strokeWidth="6" />
        {slices.map((slice, i) => (
          <circle
            key={slice.label}
            cx="21"
            cy="21"
            r="15.9"
            fill="none"
            stroke={slice.colour ?? colours[i % colours.length]}
            strokeWidth="6"
            strokeDasharray={`${total > 0 ? (slice.value / total) * 100 : 0} ${total > 0 ? 100 - (slice.value / total) * 100 : 100}`}
            strokeDashoffset={-offsets[i]}
          />
        ))}
      </svg>
      <div className="flex flex-col gap-1">
        {slices.map((slice, i) => (
          <div key={slice.label} className="flex items-center gap-2 text-[11px] text-ink-soft/70">
            <span className="h-2 w-2 rounded-full" style={{ background: slice.colour ?? colours[i % colours.length] }} />
            {slice.label}: <span className="font-semibold text-ink">{slice.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const PROGRESS_COLOURS = { red: "bg-rose-500", orange: "bg-orange-500", green: "bg-emerald-600", neutral: "bg-ink/30" };

/** Value against target, with a labelled percentage and colour rule. */
export function ProgressBar({
  value,
  target,
  label,
  kind,
}: {
  value: number;
  target: number;
  label: string;
  kind: ProgressKind;
}) {
  const pct = target > 0 ? (value / target) * 100 : 0;
  const tone = progressTone(kind, pct);
  // Rounded away from the next colour, so the figure and the colour agree: a
  // small overspend reads 101%, not 100%.
  const shown = pct > 100 ? Math.ceil(pct) : Math.floor(pct);
  return (
    <div role="img" data-tone={tone} aria-label={`${label}: ${value} of ${target}, ${shown} percent`} className="flex flex-col gap-1">
      <div className="flex justify-between text-[11px] text-ink-soft/60">
        <span>{label}</span>
        <span className="font-semibold text-ink">{shown}%</span>
      </div>
      <div className="h-2 rounded-full bg-ink/5">
        <div className={`h-2 rounded-full ${PROGRESS_COLOURS[tone]}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      {kind !== "time" && <span className="text-[10px] text-ink-soft/40">{value} of {target}</span>}
    </div>
  );
}
