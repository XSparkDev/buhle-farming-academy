import type { RagStatus } from "../types";

const GROUPS: { statuses: RagStatus[]; word: string }[] = [
  { statuses: ["red"], word: "critical" },
  { statuses: ["amber"], word: "emerging" },
  { statuses: ["green"], word: "on target" },
  { statuses: ["threshold_unset"], word: "not set" },
  { statuses: ["no_data", "not_available"], word: "no data" },
];

/** "2 critical · 1 emerging · 1 on target · 1 not set". Empty groups are left out. */
export function summarisePreview(statuses: RagStatus[]): string {
  return GROUPS.map(({ statuses: members, word }) => {
    const count = statuses.filter((s) => members.includes(s)).length;
    return count ? `${count} ${word}` : "";
  })
    .filter(Boolean)
    .join(" · ");
}

export const needsAttention = (status: RagStatus) => status === "amber" || status === "red";

/**
 * Whether any KPI has changed to critical or emerging since it was last seen.
 * A KPI seen for the first time has not changed.
 */
export function newlyNeedsAttention(
  seen: ReadonlyMap<string, RagStatus>,
  rows: { id: string; status: RagStatus }[]
): boolean {
  return rows.some(({ id, status }) => {
    const before = seen.get(id);
    return before !== undefined && before !== status && needsAttention(status);
  });
}
