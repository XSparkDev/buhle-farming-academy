import { formatTimestamp } from "../../../data/format";
import { revealAddedRow } from "../revealAddedRow";
import { ConfirmRemoveButton } from "../ConfirmDialog";
import { SelectField, TextArea, TextField } from "../RegisterFields";

/**
 * Nested editor for a project's contact log.
 *
 * RecordTable is deliberately flat: each column renders one control for one
 * cell. A contact is three fields that belong together, so it needs its own
 * small editor rather than three unrelated columns that a reader cannot tell
 * came from the same meeting.
 */
export interface ProjectContact {
  date: string;
  channel: string;
  note?: string;
  createdAt?: string;
}

export function ProjectContactsEditor({
  contacts,
  channels,
  onChange,
}: {
  contacts: ProjectContact[];
  channels: readonly string[];
  onChange: (contacts: ProjectContact[]) => void;
}) {
  const patch = (index: number, value: Partial<ProjectContact>) =>
    onChange(contacts.map((contact, i) => (i === index ? { ...contact, ...value } : contact)));

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-ink/[0.03] p-4 sm:p-5">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">
        Funder contact log
      </span>
      <p className="text-[11px] leading-relaxed text-ink-soft/50">
        Record each time you contacted the funder: date and how (email, phone call, WhatsApp, meeting). Minimum contacts
        per quarter is set in Administration.
      </p>
      {contacts.length === 0 ? (
        <p className="text-xs text-ink-soft/50">No contacts recorded yet.</p>
      ) : (
        contacts.map((contact, index) => (
          <div
            key={index}
            className="grid grid-cols-1 items-start gap-x-6 gap-y-5 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-3"
          >
            <div className="flex items-center justify-between sm:col-span-3">
              <span className="text-[11px] font-medium text-ink-soft/50">
                Contact {index + 1} · Added {formatTimestamp(contact.createdAt)}
              </span>
              <ConfirmRemoveButton
                label="Remove"
                name={`contact ${index + 1}`}
                onConfirm={() => onChange(contacts.filter((_, i) => i !== index))}
              />
            </div>
            <TextField
              label="Date"
              type="date"
              value={contact.date}
              required
              onChange={(v) => patch(index, { date: v })}
            />
            <SelectField
              label="Channel"
              value={contact.channel}
              options={channels}
              required
              onChange={(v) => patch(index, { channel: v })}
            />
            <TextArea
              label="Note"
              value={contact.note ?? ""}
              rows={1}
              onChange={(v) => patch(index, { note: v })}
            />
          </div>
        ))
      )}
      <button
        type="button"
        onClick={(event) => {
          onChange([...contacts, { date: "", channel: channels[0] ?? "", createdAt: new Date().toISOString() }]);
          revealAddedRow(event.currentTarget);
        }}
        className="self-start rounded-xl border border-ink/15 px-3 py-1.5 text-[11px] font-semibold text-ink hover:bg-ink/5"
      >
        + Add contact
      </button>
      <span className="text-[10px] text-ink-soft/40">Kept for this demo session only.</span>
    </div>
  );
}
