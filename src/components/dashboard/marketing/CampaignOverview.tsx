import type { CampaignRecord } from "../../../types/marketing";
import { BarList, DonutChart, ProgressBar } from "../../kpi/Infographics";

function totals(records: CampaignRecord[], key: (record: CampaignRecord) => string, value: (record: CampaignRecord) => number) {
  const map = new Map<string, number>();
  for (const record of records) {
    const label = key(record) || "Unspecified";
    map.set(label, (map.get(label) ?? 0) + value(record));
  }
  return [...map.entries()].map(([label, total]) => ({ label, value: total }));
}

/** All campaigns at a glance. Always on screen, and counted from the register. */
export function CampaignOverview({ records }: { records: CampaignRecord[] }) {
  // Only campaigns with a target belong in "reach against target".
  const targeted = records.filter((r) => typeof r.reachTarget === "number" && r.reachTarget > 0);
  const without = records.length - targeted.length;
  return (
    <section data-testid="campaign-overview" aria-label="All campaigns" className="rounded-2xl border border-ink/10 bg-white/70 p-5 sm:p-6">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">All campaigns</h3>
      {records.length === 0 ? (
        <p className="mt-3 text-xs text-ink-soft/50">No campaigns yet. Add one and the overview will appear here.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
          <div className="flex flex-col gap-1 lg:col-span-2">
            {targeted.length === 0 ? (
              <p className="text-xs text-ink-soft/50">No campaign has a reach target, so there is no total to compare.</p>
            ) : (
              <ProgressBar
                kind="reach"
                label="Total reach vs total target"
                value={targeted.reduce((sum, r) => sum + (r.reach ?? 0), 0)}
                target={targeted.reduce((sum, r) => sum + (r.reachTarget ?? 0), 0)}
              />
            )}
            {without > 0 && targeted.length > 0 && (
              <span className="text-[10px] text-ink-soft/40">
                {without} campaign{without === 1 ? " has" : "s have"} no reach target and {without === 1 ? "is" : "are"} left out of this bar.
              </span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">By status</span>
            <DonutChart title="Campaigns by status" slices={totals(records, (r) => r.status, () => 1)} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">By channel</span>
            <DonutChart title="Campaigns by channel group" slices={totals(records, (r) => r.channel, () => 1)} />
          </div>
          <div className="lg:col-span-2">
            <BarList title="Reach by channel" items={totals(records, (r) => r.channel, (r) => r.reach ?? 0)} />
          </div>
        </div>
      )}
    </section>
  );
}
