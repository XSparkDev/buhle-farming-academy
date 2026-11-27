/**
 * Shared CSV register definitions.
 *
 * The workbook importer (Finance, Operations) owns its own coercion rules
 * because a workbook sheet is a different shape. The registers in this
 * application are flat tables, so one small, typed layer covers them all:
 *
 *   spec.fields   - the columns the register accepts, with vocabularies
 *   spec.parse    - one mapped row -> a record, or the reasons it was refused
 *   spec.serialise- one record -> the same columns, for export
 *
 * A value is never guessed. An unknown channel, status, province, programme or
 * stage is rejected with the approved list in the message. A date must be real, in one of
 * the formats parseCsvDate lists. A number may arrive as "R 1 200,50" and is read the
 * way a South African spreadsheet writes it.
 */

export type CsvFieldType = "text" | "date" | "number" | "boolean";

export interface CsvFieldSpec {
  key: string;
  label: string;
  /** Extra header names a spreadsheet is likely to use. */
  aliases?: string[];
  required?: boolean;
  type?: CsvFieldType;
  /** Closed vocabulary. Matched case-insensitively, never extended silently. */
  values?: readonly string[];
  example?: string | number;
}

export interface CsvIssue {
  field: string;
  message: string;
}

export interface CsvRegisterSpec<T> {
  id: string;
  label: string;
  fields: CsvFieldSpec[];
  /** One mapped row -> a record, or the reasons the row was refused. */
  parse: (values: Record<string, string>, makeId: () => string) => { record?: T; issues?: CsvIssue[] };
  /** One record -> column values, keyed by field key. */
  serialise: (record: T) => Record<string, string | number | boolean | null | undefined>;
  /** A normalised value that must be unique, such as a cell number. */
  duplicateKey?: (record: T) => string;
  duplicateField?: string;
  duplicateMessage?: string;
}

export interface CsvRejectedRow {
  rowNumber: number;
  issues: CsvIssue[];
}

export interface CsvPreview<T> {
  accepted: T[];
  rejected: CsvRejectedRow[];
  headers: string[];
  mapping: Record<string, string>;
  unmappedFields: string[];
}

const normaliseHeader = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export function newCsvId(prefix = "csv"): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

/** Suggests a mapping from header names. Always shown for confirmation. */
export function suggestCsvMapping(headers: string[], fields: CsvFieldSpec[]): Record<string, string> {
  const used = new Set<string>();
  const mapping: Record<string, string> = {};
  for (const field of fields) {
    const candidates = [field.label, ...(field.aliases ?? [])].map(normaliseHeader);
    const header = headers.find((h) => !used.has(h) && candidates.includes(normaliseHeader(h)));
    if (header) {
      mapping[field.key] = header;
      used.add(header);
    }
  }
  return mapping;
}

/** Accepts YYYY-MM-DD, YYYY/MM/DD, YYYYMMDD and DD/MM/YYYY, and rejects
 *  impossible dates. */
export function parseCsvDate(text: string): string | null {
  const value = text.trim();
  const yearFirst = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  const dayFirst = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const parts = yearFirst
    ? [yearFirst[1], yearFirst[2], yearFirst[3]]
    : dayFirst
      ? [dayFirst[3], dayFirst[2], dayFirst[1]]
      : null;
  if (!parts) return null;
  const [year, month, day] = parts.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Reads "R 1 200,50", "1200.50", "1,200.50", "3,000" and "R1200" as numbers.
 * With both separators the last one is the decimal mark. A comma on its own is
 * a thousands separator only when the digits are grouped in threes; otherwise
 * it is the decimal mark, as a South African spreadsheet writes it.
 */
export function parseCsvNumber(text: string): number | null {
  let value = text
    .trim()
    .replace(/[Rr]/g, "")
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(/[^\d.,-]/g, "");
  if (!value || value === "-") return null;
  const lastComma = value.lastIndexOf(",");
  const lastDot = value.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) value = value.replace(/\./g, "").replace(/,/g, ".");
    else value = value.replace(/,/g, "");
  } else if (lastComma >= 0) {
    value = /^-?\d{1,3}(,\d{3})+$/.test(value) ? value.replace(/,/g, "") : value.replace(/,/g, ".");
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function parseCsvBoolean(text: string): boolean | null {
  const value = text.trim().toLowerCase();
  if (["yes", "y", "true", "1"].includes(value)) return true;
  if (["no", "n", "false", "0"].includes(value)) return false;
  return null;
}

export function coerceCsvField(field: CsvFieldSpec, raw: string): { value?: unknown; issue?: string } {
  const text = raw.trim();
  if (!text) {
    if (field.required) return { issue: `${field.label} is required` };
    if (field.type === "boolean") return { value: false };
    if (field.type === "number") return { value: null };
    return { value: "" };
  }

  if (field.values) {
    const match = field.values.find((v) => normaliseHeader(v) === normaliseHeader(text));
    if (!match) {
      return { issue: `"${text}" is not an approved ${field.label.toLowerCase()} (${field.values.join(", ")})` };
    }
    return { value: match };
  }

  switch (field.type) {
    case "date": {
      const date = parseCsvDate(text);
      return date ? { value: date } : { issue: `${field.label} must be a date such as 2026-09-30, 20260930 or 30/09/2026` };
    }
    case "number": {
      const number = parseCsvNumber(text);
      return number === null ? { issue: `${field.label} must be a number` } : { value: number };
    }
    case "boolean": {
      const bool = parseCsvBoolean(text);
      return bool === null ? { issue: `${field.label} must be Yes or No` } : { value: bool };
    }
    default:
      return { value: text };
  }
}

/** Coerces every mapped field in one row. Domain rules stay in the spec. */
export function coerceCsvRow(
  fields: CsvFieldSpec[],
  values: Record<string, string>
): { data: Record<string, unknown>; issues: CsvIssue[] } {
  const data: Record<string, unknown> = {};
  const issues: CsvIssue[] = [];
  for (const field of fields) {
    const result = coerceCsvField(field, values[field.key] ?? "");
    if (result.issue) issues.push({ field: field.label, message: result.issue });
    else data[field.key] = result.value;
  }
  return { data, issues };
}

export function buildCsvPreview<T>(
  spec: CsvRegisterSpec<T>,
  headers: string[],
  rows: string[][],
  mapping: Record<string, string>,
  makeId: () => string = () => newCsvId(spec.id),
  existing: T[] = []
): CsvPreview<T> {
  const accepted: T[] = [];
  const rejected: CsvRejectedRow[] = [];
  const seen = new Set<string>();
  if (spec.duplicateKey) {
    for (const record of existing) {
      const key = spec.duplicateKey(record);
      if (key) seen.add(key);
    }
  }

  rows.forEach((row, index) => {
    const values: Record<string, string> = {};
    for (const field of spec.fields) {
      const header = mapping[field.key];
      const column = header ? headers.indexOf(header) : -1;
      values[field.key] = column >= 0 ? (row[column] ?? "") : "";
    }
    const parsed = spec.parse(values, makeId);
    if (!parsed.record) {
      rejected.push({ rowNumber: index + 2, issues: parsed.issues ?? [] });
      return;
    }
    const key = spec.duplicateKey?.(parsed.record) ?? "";
    if (key && seen.has(key)) {
      rejected.push({
        rowNumber: index + 2,
        issues: [{ field: spec.duplicateField ?? spec.fields[0]?.label ?? "Row", message: spec.duplicateMessage ?? "Duplicate record" }],
      });
      return;
    }
    if (key) seen.add(key);
    accepted.push(parsed.record);
  });

  return {
    accepted,
    rejected,
    headers,
    mapping,
    unmappedFields: spec.fields.filter((f) => !mapping[f.key]).map((f) => f.label),
  };
}

export function templateCsv<T>(spec: CsvRegisterSpec<T>): string {
  const headers = spec.fields.map((f) => f.label);
  const example = spec.fields.map((f) => f.example ?? "");
  return [headers, example]
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function exportCsv<T>(spec: CsvRegisterSpec<T>, records: T[]): string {
  const headers = spec.fields.map((f) => f.label);
  const rows = records.map((record) => {
    const values = spec.serialise(record);
    return spec.fields.map((f) => {
      const value = values[f.key];
      return value === null || value === undefined ? "" : value;
    });
  });
  return [headers, ...rows]
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}
