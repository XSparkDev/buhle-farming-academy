import type { CampaignRecord } from "../../../types/marketing";
import { ProgressBar } from "../../kpi/Infographics";

const Missing = ({ children }: { children: string }) => (
  <p className="self-center text-[11px] text-ink-soft/50">{children}</p>
);

/** The share of the campaign's run that has passed, or null without both dates. */
function timeElapsedPct(campaign: CampaignRecord, now: number = Date.now()): number | null {
  const start = campaign.startDate ? new Date(campaign.startDate).getTime() : NaN;
  const end = campaign.endDate ? new Date(campaign.endDate).getTime() : NaN;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return Math.round(Math.min(1, Math.max(0, (now - start) / (end - start))) * 100);
}

/** Reach, spend and time for one campaign, shown even when the card is closed. */
export function CampaignBars({ campaign }: { campaign: CampaignRecord }) {
  const elapsed = timeElapsedPct(campaign);
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-ink/5 px-4 py-3 sm:grid-cols-3">
      {campaign.reachTarget !== null && campaign.reachTarget !== undefined && campaign.reachTarget > 0 ? (
        <ProgressBar kind="reach" label="Reach vs target" value={campaign.reach ?? 0} target={campaign.reachTarget} />
      ) : (
        <Missing>Set a reach target to see a progress bar.</Missing>
      )}
      {campaign.budget !== null && campaign.budget > 0 && campaign.spend !== null ? (
        <ProgressBar kind="spend" label="Spend vs budget" value={campaign.spend} target={campaign.budget} />
      ) : (
        <Missing>Spend and budget are needed for a spend bar.</Missing>
      )}
      {elapsed !== null ? (
        <ProgressBar kind="time" label="Time elapsed" value={elapsed} target={100} />
      ) : (
        <Missing>Start and end dates are needed for a time bar.</Missing>
      )}
    </div>
  );
}
