import { useContext, useEffect, useId, useRef, useState } from "react";
import { useEscape } from "../common/useEscape";
import { RegisterDraftContext } from "./registerDraftStore";
import { PencilIcon } from "./PencilIcon";

/**
 * A written summary that reads as text until someone chooses to change it.
 *
 * Click the text or its pencil to edit; Save keeps the change and Cancel drops
 * it. Inside a submission an unfinished edit survives a move between steps, and
 * the close prompt knows about it.
 */
export function EditableSummary({
  storageKey,
  label = "Section commentary",
  value,
  onSave,
  hint,
  placeholder,
  generated,
  onRegenerate,
}: {
  /** Names this summary uniquely within its submission. */
  storageKey: string;
  label?: string;
  value: string;
  onSave: (value: string) => void;
  hint?: string;
  placeholder?: string;
  /** The text the app would write from the rows, where it can write one. */
  generated?: string;
  onRegenerate?: () => void;
}) {
  const store = useContext(RegisterDraftContext);
  const [local, setLocal] = useState<string | null>(null);
  const draft = store ? ((store.drafts[storageKey] as string | undefined) ?? null) : local;
  const editing = draft !== null;
  const headingId = useId();
  const openButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  function setDraft(next: string | null) {
    if (!store) {
      setLocal(next);
      return;
    }
    store.setDrafts((previous) => {
      const rest = { ...previous };
      if (next === null) delete rest[storageKey];
      else rest[storageKey] = next;
      return rest;
    });
  }

  function save() {
    if (draft !== null) onSave(draft);
    returnFocus.current = true;
    setDraft(null);
    return true;
  }

  function cancel() {
    returnFocus.current = true;
    setDraft(null);
  }

  useEscape(editing, cancel);

  useEffect(() => {
    if (draft !== null) store?.handles.current.set(storageKey, { save, discard: cancel });
  });

  useEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false;
      openButton.current?.focus();
    }
  }, [editing]);

  return (
    <section data-testid="editable-summary" aria-labelledby={headingId} className="rounded-2xl border border-ink/10 bg-white/70 p-5 sm:p-6">
      <h3 id={headingId} className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">
        {label}
      </h3>
      {editing ? (
        <div className="mt-3 flex flex-col gap-3">
          <textarea
            aria-label={label}
            autoFocus
            rows={3}
            value={draft}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-butter-dark"
          />
          {hint && <p className="text-[11px] text-ink-soft/40">{hint}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={cancel} className="rounded-full border border-ink/10 px-4 py-1.5 text-xs font-semibold text-ink-soft/70 hover:bg-ink/5">
              Cancel
            </button>
            <button type="button" onClick={save} className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft">
              Save
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={openButton}
          type="button"
          aria-label={`Edit ${label}`}
          onClick={() => setDraft(value)}
          className="mt-2 flex w-full items-start justify-between gap-3 rounded-xl px-1 py-1 text-left outline-none hover:bg-ink/[0.03] focus-visible:ring-2 focus-visible:ring-butter-dark"
        >
          <span className={`whitespace-pre-wrap text-sm leading-relaxed ${value ? "text-ink-soft/80" : "text-ink-soft/40"}`}>
            {value || "Nothing written yet. Click to add a summary."}
          </span>
          <span className="shrink-0 p-1 text-ink-soft/50">
            <PencilIcon />
          </span>
        </button>
      )}
      {onRegenerate && !editing && (
        <button
          type="button"
          disabled={!generated}
          onClick={onRegenerate}
          className="mt-3 rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink-soft/70 hover:bg-ink/5 disabled:opacity-40"
        >
          Regenerate summary
        </button>
      )}
    </section>
  );
}
