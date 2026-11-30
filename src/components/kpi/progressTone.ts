export type ProgressKind = "reach" | "spend" | "time";

/** What the colour means depends on what is measured: more reach is good, more
 *  spend than budget is not, and time passing is neither. */
export function progressTone(kind: ProgressKind, percent: number): "red" | "orange" | "green" | "neutral" {
  if (kind === "reach") return percent < 40 ? "red" : percent < 80 ? "orange" : "green";
  if (kind === "spend") return percent > 100 ? "red" : percent > 90 ? "orange" : "green";
  return "neutral";
}
