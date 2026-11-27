import type { MarketingValidationIssue } from "../../../data/marketingValidation";

/** Things worth a look. Closed until asked for, and never in the way of saving. */
export function SectionNotes({ notes }: { notes: MarketingValidationIssue[] }) {
  if (notes.length === 0) return null;
  return (
    <details data-testid="section-notes" className="rounded-2xl border border-ink/10 bg-white/70">
      <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold text-ink">
        {notes.length === 1 ? "1 thing to check" : `${notes.length} things to check`}
        <span className="ml-2 font-normal text-ink-soft/50">You can still save and submit.</span>
      </summary>
      <ul className="flex flex-col gap-1.5 border-t border-ink/5 px-4 py-3">
        {notes.map((entry, i) => (
          <li key={`${entry.field}-${i}`} className="text-xs text-ink-soft/70">
            <span className="font-semibold text-ink">{entry.field}:</span> {entry.message}
          </li>
        ))}
      </ul>
    </details>
  );
}
