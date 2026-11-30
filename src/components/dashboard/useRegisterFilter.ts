import { useMemo, useState } from "react";

export interface RegisterFilterState {
  search: string;
  status: string;
  owner: string;
  from: string;
  to: string;
  /** Extra display-only selects, keyed by the record field they filter. */
  extras: Record<string, string>;
}

const EMPTY: RegisterFilterState = { search: "", status: "", owner: "", from: "", to: "", extras: {} };

/** Display-only filtering. Rows hidden here still validate, save and submit. */
export function useRegisterFilter<T extends object>(
  rows: T[],
  options: {
    searchKeys?: string[];
    statusKey?: string;
    ownerKey?: string;
    dateKey?: string;
    fields?: readonly { key: string; label: string; options: readonly string[] }[];
  } = {}
) {
  const [filter, setFilter] = useState<RegisterFilterState>(EMPTY);
  const {
    searchKeys = [],
    statusKey = "status",
    ownerKey = "owner",
    dateKey = "dateReceived",
    fields = [],
  } = options;

  const filtered = useMemo(() => {
    const term = filter.search.trim().toLowerCase();
    const from = filter.from ? new Date(filter.from).getTime() : null;
    const to = filter.to ? new Date(filter.to).getTime() : null;
    return rows.filter((row) => {
      const value = (key: string) => (row as Record<string, unknown>)[key];
      if (term && !searchKeys.some((key) => String(value(key) ?? "").toLowerCase().includes(term))) return false;
      if (filter.status && String(value(statusKey) ?? "") !== filter.status) return false;
      if (filter.owner && String(value(ownerKey) ?? "") !== filter.owner) return false;
      if (fields.some((field) => filter.extras[field.key] && String(value(field.key) ?? "") !== filter.extras[field.key])) {
        return false;
      }
      const rawDate = value(dateKey);
      const date = rawDate ? new Date(String(rawDate)).getTime() : NaN;
      if (from !== null && (!Number.isFinite(date) || date < from)) return false;
      if (to !== null && (!Number.isFinite(date) || date > to)) return false;
      return true;
    });
  }, [rows, filter, searchKeys, statusKey, ownerKey, dateKey, fields]);

  return { filter, setFilter, filtered, clear: () => setFilter(EMPTY) };
}
