import { formatDate } from "../../../data/format";
import { useId, useState } from "react";
import { localDate } from "../../../data/businessDevelopmentEngine";
import type { ProjectContact } from "../../../types/businessDevelopment";
import { ConfirmRemoveButton } from "../ConfirmDialog";
import { SelectField, TextArea, TextField } from "../RegisterFields";

export const MAX_SCREENSHOT_BYTES = 1_048_576;

/** "2026-11-27T14:05", the form a date and time input uses. */
const nowForInput = (now = new Date()) =>
  `${localDate(now)}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

const newestFirst = (a: ProjectContact, b: ProjectContact) =>
  `${b.date} ${b.time ?? "00:00"}`.localeCompare(`${a.date} ${a.time ?? "00:00"}`);

/** The contacts logged on one project, newest first, filtered by channel.
 *  Without onRemove it is read-only. */
export function ContactHistory({
  contacts,
  channels,
  onRemove,
}: {
  contacts: ProjectContact[];
  channels: readonly string[];
  onRemove?: (contact: ProjectContact) => void;
}) {
  const [filter, setFilter] = useState("All");
  // A channel since removed in Administration still has its chip while used.
  const chips = ["All", ...channels, ...new Set(contacts.map((c) => c.channel).filter((c) => !channels.includes(c)))];
  const shown = [...contacts].filter((c) => filter === "All" || c.channel === filter).sort(newestFirst);

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Filter contacts by channel" className="flex flex-wrap gap-2">
        {chips.map((chip) => {
          const total = chip === "All" ? contacts.length : contacts.filter((c) => c.channel === chip).length;
          return (
            <button
              key={chip}
              type="button"
              aria-pressed={filter === chip}
              onClick={() => setFilter(chip)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                filter === chip ? "border-ink bg-ink text-butter" : "border-ink/10 bg-white text-ink-soft/70 hover:bg-ink/5"
              }`}
            >
              {chip} ({total})
            </button>
          );
        })}
      </div>
      {shown.length === 0 ? (
        <p className="text-xs text-ink-soft/50">
          {contacts.length === 0 ? "No contacts recorded yet." : "No contacts on this channel."}
        </p>
      ) : (
        <ul aria-label="Contact history" className="flex flex-col gap-2">
          {shown.map((contact, index) => (
            <li key={contact.id ?? index} className="flex items-start gap-3 rounded-xl border border-ink/10 bg-white p-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-ink">
                  {formatDate(contact.date)} {contact.time ?? "00:00"} · {contact.channel}
                </p>
                <p className="whitespace-pre-wrap break-words text-xs text-ink-soft/70">{contact.note || "No notes."}</p>
              </div>
              {contact.screenshot && (
                <img
                  src={contact.screenshot.dataUrl}
                  alt={`Screenshot ${contact.screenshot.name}`}
                  className="h-12 w-12 shrink-0 rounded-lg border border-ink/10 object-cover"
                />
              )}
              {onRemove && (
                <ConfirmRemoveButton
                  label="Remove"
                  ariaLabel={`Remove ${contact.channel} contact of ${formatDate(contact.date)} ${contact.time ?? "00:00"}`}
                  name={`the ${contact.channel} contact of ${formatDate(contact.date)}`}
                  onConfirm={() => onRemove(contact)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One entry form for the funder contact log, with its history underneath. */
export function ProjectContactsEditor({
  contacts,
  channels,
  onChange,
}: {
  contacts: ProjectContact[];
  channels: readonly string[];
  onChange: (contacts: ProjectContact[]) => void;
}) {
  const blank = () => ({ channel: channels[0] ?? "", when: nowForInput(), note: "" });
  const [entry, setEntry] = useState(blank);
  const [screenshot, setScreenshot] = useState<ProjectContact["screenshot"]>(undefined);
  const [error, setError] = useState("");
  const [fileKey, setFileKey] = useState(0);
  const fileId = useId();

  function choose(file: File | undefined) {
    setScreenshot(undefined);
    setError("");
    if (!file) return;
    const refusal = !file.type.startsWith("image/")
      ? "Only image files can be attached."
      : file.size > MAX_SCREENSHOT_BYTES
        ? "The screenshot must be 1 MB or smaller."
        : "";
    if (refusal) {
      setError(refusal);
      setFileKey((key) => key + 1);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setScreenshot({ name: file.name, dataUrl: String(reader.result) });
    reader.readAsDataURL(file);
  }

  function add() {
    const [date, time = "00:00"] = entry.when.split("T");
    if (!entry.channel) return setError("Choose a channel.");
    if (!date) return setError("Enter the date and time of the contact.");
    if (entry.when > nowForInput()) return setError("A contact cannot be dated in the future.");
    onChange([
      ...contacts,
      {
        id: `contact-${Date.now().toString(36)}-${contacts.length}`,
        date,
        time: time.slice(0, 5),
        channel: entry.channel,
        note: entry.note.trim(),
        screenshot,
        createdAt: new Date().toISOString(),
      },
    ]);
    setEntry(blank());
    setScreenshot(undefined);
    setError("");
    setFileKey((key) => key + 1);
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl bg-ink/[0.03] p-4 sm:p-5">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">Funder contact log</span>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-soft/50">
          Record each time you contacted the funder. Earlier dates can be entered. The minimum contacts per quarter is set
          in Administration.
        </p>
      </div>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2">
        <SelectField label="Channel" value={entry.channel} options={channels} allowBlank={false} onChange={(channel) => setEntry({ ...entry, channel })} />
        <TextField label="Date and time" type="datetime-local" value={entry.when} onChange={(when) => setEntry({ ...entry, when })} />
        <TextArea label="Notes" value={entry.note} rows={2} onChange={(note) => setEntry({ ...entry, note })} />
        <div className="flex flex-col gap-1">
          <label htmlFor={fileId} className="text-xs font-medium text-ink-soft/60">
            Screenshot (optional, image up to 1 MB)
          </label>
          <input key={fileKey} id={fileId} type="file" accept="image/*" onChange={(e) => choose(e.target.files?.[0])} className="text-xs text-ink-soft/70" />
          {screenshot && <span className="text-[11px] text-ink-soft/50">{screenshot.name} ready to add</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="button" onClick={add} className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter hover:bg-ink-soft">
            Add contact
          </button>
          {error && (
            <span role="alert" className="text-xs font-medium text-rose-600">
              {error}
            </span>
          )}
        </div>
      </div>
      <ContactHistory contacts={contacts} channels={channels} onRemove={(gone) => onChange(contacts.filter((c) => c !== gone))} />
      <span className="text-[10px] text-ink-soft/40">Kept until the page is refreshed, screenshots included.</span>
    </div>
  );
}
