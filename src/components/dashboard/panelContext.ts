import { createContext, useContext } from "react";

/** True for readouts rendered inside a SectionPanel, so they draw as compact
 *  readout-strip chips there and keep their ordinary look anywhere else. */
export const SectionPanelContext = createContext(false);

export const useInSectionPanel = () => useContext(SectionPanelContext);

const NOT_DERIVABLE = /^(not derivable( yet)?|not derived yet|none recorded|not available)$/i;

/** A figure the registers cannot support shows "-", with the reason on hover. */
export function panelValue(value: string): { text: string; tooltip?: string } {
  return NOT_DERIVABLE.test(value.trim()) ? { text: "-", tooltip: "Not derivable yet" } : { text: value };
}
