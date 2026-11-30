export interface ProgressSegment {
  label: string;
  value: number;
  tone: "green" | "amber" | "red" | "grey" | "ink";
}

const COLOURS: Record<ProgressSegment["tone"], string> = {
  green: "bg-emerald-500",
  amber: "bg-butter-dark",
  red: "bg-rose-500",
  grey: "bg-ink/15",
  ink: "bg-ink",
};

/** Segmented bar with a mandatory text equivalent for screen readers. */
export function ProgressBarSegmented({
  segments,
  text,
  compact = false,
}: {
  segments: ProgressSegment[];
  text: string;
  compact?: boolean;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  return (
    <div className="flex flex-col gap-1">
      <div
        role="img"
        aria-label={text}
        className={`flex overflow-hidden rounded-full bg-ink/[0.06] ${compact ? "h-1.5" : "h-2.5"}`}
      >
        {total > 0 &&
          segments.map((segment, index) => (
            <div
              key={`${segment.label}-${index}`}
              className={COLOURS[segment.tone]}
              style={{ width: `${(segment.value / total) * 100}%` }}
              title={`${segment.label}: ${segment.value}`}
            />
          ))}
      </div>
      {compact ? (
        // In a narrow record column the sentence wraps, one clause per line,
        // so an overdue count is never cut off.
        <span className="flex flex-col whitespace-normal text-[11px] leading-snug text-ink-soft/60">
          {text.split(", ").map((clause) => (
            <span key={clause} className={clause.includes("overdue") ? "font-semibold text-rose-600" : ""}>
              {clause.replace(" reports submitted", " submitted")}
            </span>
          ))}
        </span>
      ) : (
        <span className="text-[11px] text-ink-soft/60">{text}</span>
      )}
    </div>
  );
}
