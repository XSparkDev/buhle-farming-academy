import { useMemo, useState, type ReactNode } from "react";
import { DataStoreProvider } from "./DataStoreContext";
import { DataModeContext, readDataMode, storeDataMode, type DataMode } from "./dataMode";
import type { MarketingReport } from "../types/marketing";

/** The data store for the chosen mode. Changing mode starts a fresh store. */
export function DataModeProvider({
  sampleMarketingReports,
  children,
}: {
  sampleMarketingReports: MarketingReport[];
  children: ReactNode;
}) {
  const [mode, setModeState] = useState<DataMode>(readDataMode);
  const value = useMemo(
    () => ({
      mode,
      setMode: (next: DataMode) => {
        storeDataMode(next);
        setModeState(next);
      },
    }),
    [mode]
  );
  return (
    <DataModeContext.Provider value={value}>
      <DataStoreProvider key={mode} mode={mode} initialMarketingReports={mode === "sample" ? sampleMarketingReports : []}>
        {children}
      </DataStoreProvider>
    </DataModeContext.Provider>
  );
}
