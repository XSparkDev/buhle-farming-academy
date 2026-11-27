import { useState, type ReactNode } from "react";
import { panelValue } from "./panelContext";

export interface ReadoutChip {
  label: string;
  value: ReactNode;
  tone?: "default" | "good" | "warn" | "bad";
  hint?: string;
}

/** Compact headline strip. Values that cannot be derived are passed as "-"
 *  with a hint, so the same sentence is not repeated on every card. */
export function ReadoutStrip({
  chips,
  details,
  label = "Readout details",
}: {
  chips: ReadoutChip[];
  details?: ReactNode;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const tone = {
    default: "text-ink",
    good: "text-emerald-600",
    warn: "text-butter-dark",
    bad: "text-rose-600",
  };
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white/50 p-3">
      <div className="flex flex-wrap gap-2">
        {chips.map(({ value, ...chip }) => {
          // A figure the registers cannot support reads "-", with the reason on hover.
          const shown = typeof value === "string" ? panelValue(value) : null;
          return (
          <div
            key={chip.label}
            title={shown?.tooltip ?? chip.hint}
            className="flex min-w-[7rem] flex-1 flex-col gap-0.5 rounded-xl border border-ink/5 bg-white px-3 py-2"
          >
            <span className="text-[10px] uppercase tracking-wide text-ink-soft/50">{chip.label}</span>
            <span className={`text-sm font-semibold ${tone[chip.tone ?? "default"]}`}>{shown ? shown.text : value}</span>
          </div>
          );
        })}
      </div>
      {details && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="self-start rounded-full px-2 py-1 text-[11px] font-semibold text-ink-soft/60 hover:bg-ink/5 outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
          >
            {open ? "Hide details" : label}
          </button>
          {open && <div className="accordion-panel border-t border-ink/5 pt-3">{details}</div>}
        </>
      )}
    </div>
  );
}
