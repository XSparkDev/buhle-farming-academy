/**
 * A collapsed, plain-language guide at the top of a submission modal.
 *
 * Zamo missed the training session and asked to be walked through what each
 * part means. Keeping the answer next to the form means she does not have to
 * rely on a live walkthrough to understand the states or the buttons.
 */
const DATA_SOURCE_POINT =
  "Data source shows how this section's figures got here: Manual entry = typed in by a person; CSV import = loaded from an analytics CSV file; Not submitted = nothing recorded yet.";

const BD_POINTS = [
  DATA_SOURCE_POINT,
  "Complete means the section has enough rows and no warning. Attention required means a figure in that section is red or amber and will raise a warning when you submit.",
  "Section commentary is written from the rows you enter. You can edit it, or use Regenerate summary to write it again.",
  "Move to Active Projects turns a Converted lead into a project. Carry forward copies a Won proposal into New Business and Active Projects. Return to Leads is planned for projects stuck in Awaiting funding.",
  "This is a demo. Data and history reset when you refresh the page.",
];

const MARKETING_POINTS = [
  DATA_SOURCE_POINT,
  "Complete means the section has enough rows and no warning. Attention required means a figure in that section is red or amber and will raise a warning when you submit.",
  "Each section has its own summary. Enquiries and campaigns are summarised from the records until you write your own; Regenerate summary brings that back.",
  "Status history records each change on an enquiry, so the time from New to Contacted can be reported as an average.",
  "This is a demo. Data and history reset when you refresh the page.",
];

export function HowItWorksPanel({ area }: { area: "bd" | "marketing" }) {
  const points = area === "bd" ? BD_POINTS : MARKETING_POINTS;
  return (
    <details className="rounded-2xl border border-ink/10 bg-white/70">
      <summary className="cursor-pointer px-4 py-2 text-sm font-semibold text-ink">How this works</summary>
      <ul className="list-inside list-disc space-y-1.5 border-t border-ink/10 px-4 py-3 text-xs leading-relaxed text-ink-soft/70">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </details>
  );
}
