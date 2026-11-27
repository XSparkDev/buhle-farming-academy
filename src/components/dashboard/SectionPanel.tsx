import { useContext, useState, type ReactNode } from "react";
import { PreviewPinContext, SectionControlsContext } from "./sectionChromeContext";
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
 * The top of a submission section: the figures calculated from the working
 * draft, the written summary, then the department's Early Warning preview.
 *
 * It returns siblings rather than one wrapper on purpose: a floating preview
 * sticks only within its parent, so its parent has to be the whole section.
 */
export function SectionPanel({
  figures,
  insights,
  summary,
  items = [],
  preview,
}: {
  /** Graphics that belong straight under the figures. */
  insights?: ReactNode;
  /** The section's written summary, below the figures and any insights. */
  summary?: ReactNode;
  /** The section's derived readouts. */
  figures?: ReactNode;
  items?: PanelItem[];
  previewStatus?: (kpi: Kpi | undefined, value: number | null) => { status: RagStatus | string };
  /** The department's own Early Warning preview card. */
  preview?: (items: PanelItem[]) => ReactNode;
}) {
  const controls = useContext(SectionControlsContext);
  return (
    <>
      {figures ? (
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
      ) : null}
      {insights}
      {summary}
      {preview && items.some((item) => item.kpi) ? <FloatablePreview>{preview(items)}</FloatablePreview> : null}
      {controls}
    </>
  );
}

/** Adds the float switch to a preview card. Off, the card scrolls with the
 *  page; on, it stays at the top of the window while the section scrolls. */
function FloatablePreview({ children }: { children: ReactNode }) {
  const pin = useContext(PreviewPinContext);
  const [localFloating, setLocalFloating] = useState(false);
  const floating = pin ? pin.pinned : localFloating;
  const setFloating = pin ? pin.setPinned : setLocalFloating;
  const label = floating ? "Stop floating the preview" : "Float the preview while scrolling";
  return (
    <div
      data-testid="early-warning"
      data-floating={floating}
      className={floating ? "sticky top-0 z-20" : "relative"}
    >
      {/* A floating card is capped and scrolls inside itself, so a long
          preview can never cover the form underneath it. */}
      <div
        className={`rounded-2xl transition-shadow duration-300 ${
          floating ? "max-h-[38vh] overflow-y-auto overscroll-contain shadow-[0_16px_40px_rgba(23,20,15,0.35)]" : ""
        }`}
      >
        {children}
      </div>
      <button
        type="button"
        aria-pressed={floating}
        aria-label={label}
        title={label}
        onClick={() => setFloating(!floating)}
        className={`absolute right-3 top-2.5 flex h-8 w-8 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-butter ${
          floating ? "bg-butter text-ink" : "bg-white/10 text-white/70 hover:bg-white/20 hover:text-white"
        }`}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill={floating ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 17v5" />
          <path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7Z" />
        </svg>
      </button>
    </div>
  );
}
