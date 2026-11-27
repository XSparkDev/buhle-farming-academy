import { panelValue } from "./panelContext";

/** One readout-strip chip. */
export function PanelFigure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const shown = panelValue(value);
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-ink/5 bg-white px-3 py-2">
      <span className="text-[10px] uppercase tracking-wide text-ink-soft/50">{label}</span>
      <span className="text-sm font-semibold text-ink" title={shown.tooltip}>
        {shown.text}
      </span>
      {hint && <span className="text-[11px] text-ink-soft/40">{hint}</span>}
    </div>
  );
}
