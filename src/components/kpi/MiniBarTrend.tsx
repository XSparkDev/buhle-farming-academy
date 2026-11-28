import { formatPeriod } from "../../data/dates";

/** "2026-09" -> "Sep" (the full month and year is in the tooltip). */
const shortLabel = (period: string) => {
  const full = formatPeriod(period);
  return full === period ? period : full.slice(0, 3);
};

export function MiniBarTrend({ data }: { data: { period: string; value: number }[] }) {
  const max = Math.max(...data.map((d) => d.value));
  const min = Math.min(...data.map((d) => d.value));
  const range = max - min || 1;

  return (
    <div className="flex h-28 gap-2.5">
      {data.map((d, i) => {
        const heightPct = 20 + ((d.value - min) / range) * 80;
        const isLast = i === data.length - 1;
        return (
          <div key={d.period} title={formatPeriod(d.period)} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            {/* The bar's % height needs a parent with a definite height: this box fills the space above the label. */}
            <div className="flex w-full flex-1 items-end">
              <div
                className={`w-full rounded-full ${isLast ? "bg-butter" : "bg-ink/15"}`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
            <span className={`text-[10px] ${isLast ? "font-semibold text-ink" : "text-ink-soft/40"}`}>{shortLabel(d.period)}</span>
          </div>
        );
      })}
    </div>
  );
}
