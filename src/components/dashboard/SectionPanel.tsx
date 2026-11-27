import type { ReactNode } from "react";
import { AccordionGroup } from "../common/Accordion";
import type { Kpi, RagStatus } from "../../types";
import { SectionPanelContext } from "./panelContext";

export interface PanelItem {
  kpi: Kpi | undefined;
  value: number | null;
  emptyNote: string;
  label?: string;
}

/**
 * The panel at the top of a submission section: the figures calculated from the
 * working draft. At the client's request it shows nothing else, so a section
 * with no derived figures has no panel. The KPI inputs the sections pass are
 * accepted but not displayed.
 */
export function SectionPanel({
  figures,
}: {
  /** The section's derived readouts. */
  figures?: ReactNode;
  items?: PanelItem[];
  previewStatus?: (kpi: Kpi | undefined, value: number | null) => { status: RagStatus | string };
  preview?: (items: PanelItem[]) => ReactNode;
}) {
  if (!figures) return null;

  return (
    <div data-testid="section-panel">
      <AccordionGroup
        defaultOpen="figures"
        items={[
          {
            id: "figures",
            title: "Section figures",
            summary: "Calculated from this working draft",
            detail: (
              <SectionPanelContext.Provider value={true}>
                <div className="flex flex-col gap-3">{figures}</div>
              </SectionPanelContext.Provider>
            ),
          },
        ]}
      />
    </div>
  );
}
