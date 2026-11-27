import { useMemo, useState } from "react";
import { parseCsv, downloadCsv } from "../../data/csv";
import {
  buildCsvPreview,
  newCsvId,
  suggestCsvMapping,
  templateCsv,
  type CsvPreview,
  type CsvRegisterSpec,
} from "../../data/csvRegister";
import { useToast } from "./ToastContext";

const inputClass = "w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink";

async function readFile(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/**
 * A generic CSV import for the flat registers.
 *
 *     CHOOSE FILE -> DETECT HEADERS -> MAP COLUMNS -> VALIDATE
 *                 -> PREVIEW ACCEPTED / REJECTED -> REPLACE OR APPEND -> COMMIT
 *
 * Nothing is written until the manager has seen the preview and chosen what to
 * do with existing rows. A rejected row is listed with the reason and the field,
 * so the person who exported the file can fix that line rather than guessing.
 */
export function CsvImportWizard<T>({
  spec,
  existingCount,
  existing = [],
  onCommit,
  onCancel,
}: {
  spec: CsvRegisterSpec<T>;
  existingCount: number;
  existing?: T[];
  onCommit: (records: T[], mode: "replace" | "append") => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<CsvPreview<T> | null>(null);
  const [mode, setMode] = useState<"replace" | "append">("replace");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const unmappedRequired = useMemo(
    () => spec.fields.filter((f) => f.required && !mapping[f.key]).map((f) => f.label),
    [spec.fields, mapping]
  );

  async function handleFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError("");
    setPreview(null);
    setFileName(file.name);
    try {
      const text = await readFile(file);
      const parsed = parseCsv(text);
      if (parsed.length === 0) {
        setError("The file is empty.");
        setHeaders([]);
        setRows([]);
        return;
      }
      const nextHeaders = parsed[0];
      setHeaders(nextHeaders);
      setRows(parsed.slice(1));
      setMapping(suggestCsvMapping(nextHeaders, spec.fields));
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "The file could not be read.";
      setError(reason);
      toast.error(`Import failed: ${reason}`);
    } finally {
      setBusy(false);
    }
  }

  function validate() {
    const built = buildCsvPreview(spec, headers, rows, mapping, () => newCsvId(spec.id), existing);
    setPreview(built);
    if (built.accepted.length === 0) {
      toast.error("No rows could be imported with the current mapping.");
    }
  }

  function commit() {
    if (!preview || preview.accepted.length === 0) return;
    onCommit(preview.accepted, mode);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">1. Choose a CSV file</p>
        <p className="mt-1 text-xs text-ink-soft/55">
          One row per record. The first row must contain the column names.
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-ink-soft/60">CSV file</span>
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              className={`${inputClass} text-xs file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-3 file:py-1 file:text-xs file:text-butter`}
            />
          </label>
          <button
            type="button"
            onClick={() => downloadCsv(`${spec.id}-template.csv`, templateCsv(spec))}
            className="self-start rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5"
          >
            Download template
          </button>
          {fileName && <p className="text-[11px] text-ink-soft/50">Read {fileName} - {headers.length} column(s), {rows.length} row(s).</p>}
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-[11px] text-rose-700">{error}</p>}
        </div>
      </div>

      {headers.length > 0 && (
        <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">2. Map the columns</p>
            <p className="text-[11px] text-ink-soft/40">Suggested from the headers - check each one</p>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {spec.fields.map((field) => (
              <label key={field.key} className="flex flex-col gap-1">
                <span className="text-xs font-medium text-ink-soft/60">
                  {field.label}
                  {field.required && <span className="ml-1 text-rose-500">*</span>}
                </span>
                <select
                  className="w-full rounded-xl border border-ink/10 bg-white px-3 py-1.5 text-xs text-ink"
                  value={mapping[field.key] ?? ""}
                  onChange={(e) => {
                    setMapping((prev) => {
                      const next = { ...prev };
                      if (e.target.value === "") delete next[field.key];
                      else next[field.key] = e.target.value;
                      return next;
                    });
                    setPreview(null);
                  }}
                >
                  <option value="">Not mapped</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          {unmappedRequired.length > 0 && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
              Still unmapped: {unmappedRequired.join(", ")}. Every row will be rejected until these are mapped.
            </p>
          )}

          <button
            type="button"
            onClick={validate}
            className="mt-3 rounded-full border border-ink/15 px-4 py-1.5 text-xs font-semibold text-ink hover:bg-ink/5"
          >
            Validate rows
          </button>
        </div>
      )}

      {preview && (
        <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">
            3. Preview - nothing has been saved yet
          </p>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-ink-soft/60">
            <span>
              <strong className="text-ink">{preview.accepted.length}</strong> row(s) will be imported
            </span>
            <span>
              <strong className="text-ink">{preview.rejected.length}</strong> row(s) will be skipped
            </span>
          </div>

          {preview.unmappedFields.length > 0 && (
            <p className="mt-2 rounded-xl bg-butter/20 px-3 py-2 text-[11px] text-ink-soft/70">
              Not covered by the mapping: {preview.unmappedFields.join(", ")}. These stay blank rather than being guessed.
            </p>
          )}

          {preview.rejected.length > 0 && (
            <details className="mt-2" open>
              <summary className="cursor-pointer text-xs font-semibold text-ink">
                The {preview.rejected.length} row(s) that will be skipped
              </summary>
              <ul className="mt-1.5 flex flex-col gap-1">
                {preview.rejected.map((row) => (
                  <li key={row.rowNumber} className="text-[11px] text-ink-soft/60">
                    Row {row.rowNumber}: {row.issues.map((issue) => `${issue.field} - ${issue.message}`).join("; ")}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className="mt-3">
            <p className="text-xs font-medium text-ink-soft/60">
              {existingCount > 0 ? `The register already holds ${existingCount} row(s)` : "The register is empty"}
            </p>
            <div className="mt-1 flex flex-col gap-1.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-soft/70">
                <input type="radio" name="csv-import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} className="accent-ink" />
                Replace the existing rows with the imported rows
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-soft/70">
                <input type="radio" name="csv-import-mode" checked={mode === "append"} onChange={() => setMode("append")} className="accent-ink" />
                Append the imported rows to the existing rows
              </label>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={commit}
              disabled={preview.accepted.length === 0}
              className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-butter disabled:cursor-not-allowed disabled:opacity-40"
            >
              Import {preview.accepted.length} row(s)
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-ink/15 px-4 py-1.5 text-xs font-semibold text-ink hover:bg-ink/5"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
