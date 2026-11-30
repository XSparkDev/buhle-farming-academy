import { useState } from "react";
import { useDataModeSwitch, type DataMode } from "../../data/dataMode";
import { ConfirmDialog } from "../dashboard/ConfirmDialog";
import { useToast } from "../common/ToastContext";

const OPTIONS: { mode: DataMode; label: string }[] = [
  { mode: "sample", label: "Sample data" },
  { mode: "real", label: "Real data" },
];

const EXPLAIN: Record<DataMode, string> = {
  sample: "Made-up figures, for demonstrations and training.",
  real: "No sample figures. Only what people enter appears. It is not saved to the database yet, so refreshing clears it.",
};

/** Switches the whole dashboard between sample and real data. */
export function DataModeSwitch() {
  const control = useDataModeSwitch();
  const toast = useToast();
  const [asking, setAsking] = useState<DataMode | null>(null);
  if (!control) return null;
  const { mode, setMode } = control;
  const target = OPTIONS.find((o) => o.mode === asking);

  return (
    // The dialog sits beside the card, not in it: the card's blur would trap it.
    <>
    <div className="card-surface flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-ink/10 px-5 py-4 shadow-sm">
      <div className="min-w-0 flex-1 basis-64">
        <p id="data-mode-label" className="text-sm font-semibold text-ink">Data shown in the dashboard</p>
        <p className="text-xs text-ink-soft/60">{EXPLAIN[mode]} This choice applies to this browser only.</p>
      </div>
      <div role="group" aria-labelledby="data-mode-label" className="flex gap-1 rounded-full bg-ink/[0.06] p-1">
        {OPTIONS.map((option) => (
          <button
            key={option.mode}
            type="button"
            aria-pressed={mode === option.mode}
            onClick={() => option.mode !== mode && setAsking(option.mode)}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
              mode === option.mode ? "bg-ink text-butter shadow-sm" : "text-ink-soft/70 hover:bg-ink/5"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
      <ConfirmDialog
        open={asking !== null}
        title={`Switch to ${target?.label.toLowerCase()}?`}
        message="Anything entered since the page was opened (submissions, drafts and changes to actions or settings) will be cleared. Users and their access are not affected."
        onClose={() => setAsking(null)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => {} },
          {
            label: "Switch",
            onClick: () => {
              if (!target) return;
              setMode(target.mode);
              toast.success(`Now showing ${target.label.toLowerCase()}`);
            },
          },
        ]}
      />
    </>
  );
}
