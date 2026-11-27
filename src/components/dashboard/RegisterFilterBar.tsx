import { departmentDisplayName } from "../../data/masterData";
import type { RegisterFilterState } from "./useRegisterFilter";

/** Compact search/status/owner/date bar used above every register. Filter
 *  state is local and never persisted. */
export function RegisterFilterBar({
  filter,
  setFilter,
  onClear,
  showing,
  total,
  statuses = [],
  statusLabel = "Status",
  owners = [],
  searchLabel = "Search records",
  showDates = true,
  fields = [],
}: {
  filter: RegisterFilterState;
  setFilter: (next: RegisterFilterState) => void;
  onClear: () => void;
  showing: number;
  total: number;
  statuses?: readonly string[];
  /** What the status select really filters, where it is not a status. */
  statusLabel?: string;
  owners?: readonly string[];
  searchLabel?: string;
  showDates?: boolean;
  /** Extra select filters, e.g. Channel / Programme / Province. */
  fields?: readonly { key: string; label: string; options: readonly string[] }[];
}) {
  const controlClass = "rounded-full border border-ink/10 bg-white px-3 py-1.5 text-xs text-ink outline-none focus:border-butter-dark";
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white/50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-ink-soft/50">Search</span>
          <input
            type="search"
            aria-label={searchLabel}
            value={filter.search}
            onChange={(e) => setFilter({ ...filter, search: e.target.value })}
            placeholder={searchLabel}
            className={controlClass}
          />
        </label>
        {statuses.length > 0 && (
          <label className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-ink-soft/50">{statusLabel}</span>
            <select
              aria-label={`Filter by ${statusLabel.toLowerCase()}`}
              value={filter.status}
              onChange={(e) => setFilter({ ...filter, status: e.target.value })}
              className={controlClass}
            >
              <option value="">All</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {departmentDisplayName(s)}
                </option>
              ))}
            </select>
          </label>
        )}
        {owners.length > 0 && (
          <label className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-ink-soft/50">Owner</span>
            <select
              aria-label="Filter by owner"
              value={filter.owner}
              onChange={(e) => setFilter({ ...filter, owner: e.target.value })}
              className={controlClass}
            >
              <option value="">All</option>
              {owners.map((o) => (
                <option key={o} value={o}>
                  {departmentDisplayName(o)}
                </option>
              ))}
            </select>
          </label>
        )}
        {fields.map((field) => (
          <label className="flex items-center gap-2" key={field.key}>
            <span className="text-[11px] font-medium text-ink-soft/50">{field.label}</span>
            <select
              aria-label={`Filter by ${field.label.toLowerCase()}`}
              value={filter.extras[field.key] ?? ""}
              onChange={(e) =>
                setFilter({ ...filter, extras: { ...filter.extras, [field.key]: e.target.value } })
              }
              className={controlClass}
            >
              <option value="">All</option>
              {field.options.map((option) => (
                <option key={option} value={option}>
                  {departmentDisplayName(option)}
                </option>
              ))}
            </select>
          </label>
        ))}
        {showDates && (
          <>
            <label className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-ink-soft/50">From</span>
              <input
                type="date"
                aria-label="Filter from date"
                value={filter.from}
                onChange={(e) => setFilter({ ...filter, from: e.target.value })}
                className={controlClass}
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-ink-soft/50">To</span>
              <input
                type="date"
                aria-label="Filter to date"
                value={filter.to}
                onChange={(e) => setFilter({ ...filter, to: e.target.value })}
                className={controlClass}
              />
            </label>
          </>
        )}
        <button type="button" onClick={onClear} className="rounded-full px-3 py-1.5 text-xs font-semibold text-ink-soft/60 hover:bg-ink/5">
          Clear
        </button>
        <span aria-live="polite" className="ml-auto text-[11px] font-medium text-ink-soft/50">
          Showing {showing} of {total}
        </span>
      </div>
    </div>
  );
}
