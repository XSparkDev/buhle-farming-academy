import type { ReactNode } from "react";
import { formatDate, formatMoney } from "../../../data/format";
import type { CampaignRecord } from "../../../types/marketing";
import { ROW } from "../recordRow";
import { StatusChip } from "../StatusChip";

/**
 * The key figures of a closed campaign card, each under its own heading.
 *
 * Campaigns are cards in a grid, so one heading row cannot sit above them. Each
 * card carries the headings instead, on the same fixed columns, so values line
 * up from card to card.
 */
export function CampaignFieldRow({ campaign, currencySymbol }: { campaign: CampaignRecord; currencySymbol: string }) {
  const fields: { label: string; value: ReactNode }[] = [
    { label: "Channel", value: campaign.channel ? <StatusChip status={campaign.channel} tone="blue" compact /> : "-" },
    { label: "Status", value: campaign.status ? <StatusChip status={campaign.status} compact /> : "-" },
    { label: "Start", value: formatDate(campaign.startDate) },
    { label: "End", value: formatDate(campaign.endDate) },
    { label: "Budget", value: formatMoney(campaign.budget, currencySymbol) },
    { label: "Spend", value: formatMoney(campaign.spend, currencySymbol) },
    {
      label: "Reach",
      value: campaign.reach === null || campaign.reach === undefined ? "-" : campaign.reach.toLocaleString("en-ZA"),
    },
  ];
  return (
    <dl data-testid="campaign-fields" className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-ink/5 px-4 py-3 sm:grid-cols-4">
      {fields.map((field) => (
        <div key={field.label} className="min-w-0">
          <dt className={ROW.heading}>{field.label}</dt>
          <dd className="mt-1 truncate text-[11px] tabular-nums text-ink-soft/80">{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}
