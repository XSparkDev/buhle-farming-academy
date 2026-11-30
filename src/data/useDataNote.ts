import { useOptionalDataStore } from "./DataStoreContext";

/** The current mode, and the short warning shown beside figures and forms. */
export function useDataNote() {
  const mode = useOptionalDataStore()?.dataMode ?? "sample";
  return { mode, isReal: mode === "real", note: mode === "real" ? "not saved yet" : "demo only" };
}
