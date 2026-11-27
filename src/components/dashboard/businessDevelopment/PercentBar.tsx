import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { PERCENT_STEPS, snapPercent, stageForPercent } from "../../../data/businessDevelopmentEngine";

const LOWEST = PERCENT_STEPS[0];
const HIGHEST = PERCENT_STEPS[PERCENT_STEPS.length - 1];

function Track({ percent, className }: { percent: number; className: string }) {
  return (
    <span className={`block w-full overflow-hidden rounded-full bg-ink/10 ${className}`}>
      <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
    </span>
  );
}

/** The small read-only bar shown on a collapsed project row. */
export function PercentBar({ percent }: { percent: number }) {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <Track percent={percent} className="h-1.5" />
      <span className="text-[11px] text-ink-soft/60">{percent}% complete</span>
    </span>
  );
}

/** Drag or use the arrow keys. It rests only on the four stage points. */
export function PercentSlider({ percent, onChange }: { percent: number; onChange: (percent: number) => void }) {
  const track = useRef<HTMLDivElement>(null);

  const move = (next: number) => {
    const snapped = snapPercent(next);
    if (snapped !== percent) onChange(snapped);
  };

  function fromPointer(event: PointerEvent) {
    const box = track.current?.getBoundingClientRect();
    if (box && box.width > 0) move(((event.clientX - box.left) / box.width) * 100);
  }

  function onKeyDown(event: KeyboardEvent) {
    const at = PERCENT_STEPS.indexOf(snapPercent(percent));
    const targets: Record<string, number> = {
      ArrowRight: PERCENT_STEPS[Math.min(at + 1, PERCENT_STEPS.length - 1)],
      ArrowUp: PERCENT_STEPS[Math.min(at + 1, PERCENT_STEPS.length - 1)],
      ArrowLeft: PERCENT_STEPS[Math.max(at - 1, 0)],
      ArrowDown: PERCENT_STEPS[Math.max(at - 1, 0)],
      Home: LOWEST,
      End: HIGHEST,
    };
    if (event.key in targets) {
      event.preventDefault();
      move(targets[event.key]);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium text-ink-soft/60">Percent complete</span>
        <span className="text-sm font-bold text-ink">{percent}%</span>
      </div>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Percent complete"
        aria-valuemin={LOWEST}
        aria-valuemax={HIGHEST}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% complete, ${stageForPercent(percent)}`}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          fromPointer(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons === 1) fromPointer(event);
        }}
        className="cursor-pointer touch-none rounded-full py-2 outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
      >
        <Track percent={percent} className="h-3" />
      </div>
      {/* Each label sits at its own point along the bar. */}
      <div className="relative h-4 text-[10px] text-ink-soft/40" aria-hidden="true">
        {PERCENT_STEPS.map((step) => (
          <span
            key={step}
            className="absolute"
            style={{ left: `${step}%`, transform: `translateX(${step === HIGHEST ? "-100%" : "-50%"})` }}
          >
            {step}%
          </span>
        ))}
      </div>
      <span className="text-[11px] text-ink-soft/40">Moves with the Stage: changing one changes the other.</span>
    </div>
  );
}
