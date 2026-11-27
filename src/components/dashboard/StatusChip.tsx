import type { ReactNode } from "react";

export type ChipTone = "grey" | "blue" | "indigo" | "green" | "amber" | "red" | "dark" | "neutral";

const TONES: Record<ChipTone, string> = {
  grey: "bg-ink/[0.06] text-ink-soft/60 border-ink/10",
  blue: "bg-sky-50 text-sky-700 border-sky-200",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-butter/40 text-ink border-butter-dark",
  red: "bg-rose-50 text-rose-700 border-rose-200",
  dark: "bg-ink text-butter border-ink",
  neutral: "bg-white text-ink-soft/60 border-ink/10",
};

/** One colour map for the whole app. Status is never colour alone: the label
 *  is always printed next to the dot. */
const STATUS_TONES: Record<string, ChipTone> = {
  new: "grey",
  contacted: "blue",
  qualified: "indigo",
  converted: "green",
  closed: "grey",
  "closed-lost": "red",
  lost: "red",
  won: "green",
  submitted: "blue",
  draft: "grey",
  "under review": "indigo",
  negotiation: "amber",
  withdrawn: "grey",
  parked: "grey",
  active: "green",
  "on hold": "amber",
  completed: "dark",
  cancelled: "red",
  contacted_followup: "blue",
  "follow-up": "indigo",
  enrolled: "green",
  "awaiting decision": "amber",
  unreachable: "red",
  duplicate: "grey",
  upcoming: "grey",
  "due soon": "amber",
  "on time": "green",
  "submitted on time": "green",
  "submitted late": "amber",
  overdue: "red",
  implementation: "green",
  maintenance: "blue",
  "project close-out": "dark",
  "awaiting funding": "amber",
};

export function toneForStatus(status: string): ChipTone {
  return STATUS_TONES[status.trim().toLowerCase()] ?? "neutral";
}

export function StatusChip({
  status,
  tone,
  compact = false,
}: {
  status: string;
  tone?: ChipTone;
  compact?: boolean;
}) {
  const resolved = tone ?? toneForStatus(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${compact ? "text-[10px]" : "text-[11px]"} font-semibold ${TONES[resolved]}`}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      {status || "-"}
    </span>
  );
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: ChipTone }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
