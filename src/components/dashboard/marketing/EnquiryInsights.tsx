import { useId, useState } from "react";
import { averageDaysToFirstContact, countBy, enquiryFunnel } from "../../../data/marketingEngine";
import type { EnquiryRecord } from "../../../types/marketing";
import { BarList, DonutChart, FunnelChart } from "../../kpi/Infographics";

const Heading = ({ children }: { children: string }) => (
  <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">{children}</span>
);

/** Where the enquiries are, counted from the register. Nothing is typed. */
export function EnquiryInsights({ records }: { records: EnquiryRecord[] }) {
  const days = averageDaysToFirstContact(records);
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  return (
    <section data-testid="enquiry-insights" aria-label="Insights" className="rounded-2xl border border-ink/10 bg-white/70 p-5 sm:p-6">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={`${open ? "Collapse" : "Expand"} Insights`}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-3 rounded-lg text-left text-xs font-semibold uppercase tracking-wide text-ink-soft/50 outline-none focus-visible:ring-2 focus-visible:ring-butter-dark"
        >
          Insights
          <span aria-hidden="true" className={`text-base transition-transform ${open ? "rotate-180" : ""}`}>
            ▾
          </span>
        </button>
      </h3>
      <div id={bodyId} hidden={!open}>
      {!open ? null : records.length === 0 ? (
        <p className="mt-3 text-xs text-ink-soft/50">No enquiries yet. Add one and the insights will appear here.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Heading>Funnel</Heading>
            <FunnelChart steps={enquiryFunnel(records)} />
            <span className="text-[10px] text-ink-soft/40">
              Each step counts the enquiries that got at least that far, with the share of the step before.
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <Heading>By programme</Heading>
            <DonutChart title="Enquiries by programme" slices={countBy(records, "programmeInterest")} />
          </div>
          <BarList title="Enquiries by channel" items={countBy(records, "channel")} />
          <BarList title="Enquiries by province" items={countBy(records, "province")} />
          <div className="flex flex-col gap-1 lg:col-span-2">
            <Heading>Average days to first contact</Heading>
            <span className="text-lg font-bold text-ink">
              {days === null ? "-" : `${days.toLocaleString("en-ZA", { maximumFractionDigits: 1 })} days`}
            </span>
            {days === null && (
              <span className="text-[11px] text-ink-soft/50">No enquiry has been marked Contacted yet.</span>
            )}
          </div>
        </div>
      )}
      </div>
    </section>
  );
}
