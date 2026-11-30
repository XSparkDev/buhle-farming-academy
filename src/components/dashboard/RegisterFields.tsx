import { useInSectionPanel } from "./panelContext";
import { PanelFigure } from "./PanelFigure";
import { useId, type ReactNode } from "react";

/**
 * Shared form primitives for every register-based submission.
 *
 * Operations and Commercial Farming each capture seven registers, and each
 * register is the same shape of thing: a table of rows, each row a set of typed
 * columns, with add and remove. Rather than fourteen hand-written tables that
 * drift apart, the sections describe their columns and this file renders them.
 *
 * The look matches the HR and Finance field sets exactly, so a manager moving
 * between submission screens sees the same controls in the same places.
 *
 * Two rules the components enforce structurally rather than by convention:
 *
 *  1. NOTHING DERIVED IS EDITABLE. There is no percentage input here at all.
 *     Attendance rates, completion rates and dropout rates are computed from the
 *     rows in the table, because a typed rate and the register behind it can
 *     disagree, and then nobody can tell which one the board was shown.
 *
 *  2. COUNTS THAT WERE NOT COUNTED STAY EMPTY. Number fields hold `null` until
 *     something is typed, and render blank. A blank cell is "not known"; a zero
 *     would read as "nobody attended", which is a completely different claim.
 */

const inputClass =
  "w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-soft/25 outline-none focus:border-butter-dark";

export function TextField({
  label,
  value,
  onChange,
  required,
  hint,
  placeholder,
  type = "text",
  wide,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  type?: "text" | "date" | "datetime-local";
  wide?: boolean;
}) {
  return (
    <label className={`flex flex-col gap-1 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-xs font-medium text-ink-soft/60">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>
      <input
        type={type}
        placeholder={placeholder}
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="text-[11px] text-ink-soft/40">{hint}</span>}
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  required,
  hint,
  suffix,
  prefix,
  step = "1",
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  required?: boolean;
  hint?: string;
  suffix?: string;
  prefix?: string;
  step?: string | number;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-ink-soft/60">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>
      <div className="flex items-center gap-2">
        {prefix && <span className="shrink-0 text-xs text-ink-soft/50">{prefix}</span>}
        <input
          type="number"
          step={step}
          className={inputClass}
          value={value === null ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
        {suffix && <span className="shrink-0 text-xs text-ink-soft/50">{suffix}</span>}
      </div>
      {hint && <span className="text-[11px] text-ink-soft/40">{hint}</span>}
    </label>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  required,
  hint,
  allowBlank = true,
  blankLabel = "Not set",
  blankDisabled = false,
  optionLabel,
  wide,
}: {
  label: string;
  value: T | "";
  options: readonly T[];
  onChange: (value: T | "") => void;
  required?: boolean;
  hint?: string;
  allowBlank?: boolean;
  blankLabel?: string;
  blankDisabled?: boolean;
  optionLabel?: (value: string) => string;
  wide?: boolean;
}) {
  return (
    <label className={`flex flex-col gap-1 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-xs font-medium text-ink-soft/60">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value as T | "")}>
        {allowBlank && (
          <option value="" disabled={blankDisabled}>
            {blankLabel}
          </option>
        )}
        {options.map((o) => (
          <option key={o} value={o}>
            {optionLabel ? optionLabel(o) : o}
          </option>
        ))}
      </select>
      {hint && <span className="text-[11px] text-ink-soft/40">{hint}</span>}
    </label>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-ink/[0.03] px-3 py-2">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-ink/20 accent-ink"
      />
      <span className="text-xs text-ink-soft/70">
        {label}
        {hint && <span className="block text-[11px] text-ink-soft/40">{hint}</span>}
      </span>
    </label>
  );
}

/** Free-text owner input with a datalist of suggested colleagues.
 *  Free text is kept so older rows with different owners stay valid. */
export function OwnerField({
  label = "Owner",
  value,
  onChange,
  suggestions,
  required,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: readonly string[];
  required?: boolean;
}) {
  const id = useId();
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-ink-soft/60">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>
      <input list={id} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id={id}>
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </label>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  hint,
  rows = 2,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-ink-soft/60">{label}</span>
      <textarea
        rows={rows}
        placeholder={placeholder}
        className={`${inputClass} resize-y`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="text-[11px] text-ink-soft/40">{hint}</span>}
    </label>
  );
}

export function Fieldset({
  title,
  description,
  children,
  aside,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-ink/10 bg-white/60 p-5 sm:p-6">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {description && <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft/50">{description}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** A derived figure. Read-only by construction: a register submission never
 *  types a rate or a total. */
export function Readout({ label, value, hint }: { label: string; value: string; hint?: string }) {
  if (useInSectionPanel()) return <PanelFigure label={label} value={value} hint={hint} />;
  return (
    <div className="rounded-xl bg-white px-3 py-2">
      <p className="text-[11px] text-ink-soft/45">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-ink">{value}</p>
      {hint && <p className="text-[11px] text-ink-soft/40">{hint}</p>}
    </div>
  );
}
