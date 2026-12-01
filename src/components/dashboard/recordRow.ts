import type { SummaryColumn } from "./RecordBlock";

/**
 * The widths of a collapsed record row. The column headings use the same
 * classes, so a heading and every value under it line up.
 */
export const ROW = {
  frame: "flex items-center gap-2 px-3",
  /** On a phone the name takes the first line; chips and pencil go under it. */
  wrap: "max-sm:flex-wrap max-sm:[&>button:first-child]:basis-full",
  main: "flex min-w-0 flex-1 items-center gap-3",
  chevron: "w-3.5 shrink-0",
  first: "min-w-0 flex-[1.4]",
  /** Later columns drop out as the screen narrows. */
  column: (position: number) => `min-w-0 flex-1 ${position < 2 ? "hidden sm:block" : "hidden lg:block"}`,
  badge: "flex w-24 shrink-0 justify-start overflow-hidden max-sm:w-auto",
  status: "flex w-28 shrink-0 justify-start overflow-hidden max-sm:w-auto sm:w-40",
  pencil: "flex w-7 shrink-0 justify-center max-sm:ml-auto",
  right: "text-right tabular-nums",
  /** The look of a column heading, wherever one is drawn. */
  heading: "text-[10px] font-semibold uppercase tracking-wide text-ink-soft/50",
} as const;

/** At most this many columns show in a collapsed row. */
export const MAX_COLUMNS = 6;

/** The columns a collapsed row shows. A column that the status chip already
 *  shows is left out, so nothing appears twice. */
export function rowColumns<T>(columns: SummaryColumn<T>[], statusKey?: string): SummaryColumn<T>[] {
  return columns.filter((column, index) => index === 0 || column.key !== statusKey).slice(0, MAX_COLUMNS);
}
