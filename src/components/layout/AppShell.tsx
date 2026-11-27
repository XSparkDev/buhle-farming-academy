import { useEffect, useState, type ReactNode } from "react";
import { useKpiPublisher } from "../../data/useLiveKpis";
import { hasRemoteChanges, refreshRemoteChanges } from "../../data/storage";
import { TopNav } from "./TopNav";
import { DemoBanner } from "../common/DemoBanner";

export function AppShell({ children }: { children: ReactNode }) {
  const [syncError, setSyncError] = useState<string | null>(null);
  const [rollbacks, setRollbacks] = useState(0);
  const [remoteChange, setRemoteChange] = useState(false);
  useKpiPublisher();
  useEffect(() => {
    const handler = () => setRemoteChange(hasRemoteChanges());
    window.addEventListener("buhle-remote-change", handler);
    return () => window.removeEventListener("buhle-remote-change", handler);
  }, []);
  async function showLatest() {
    await refreshRemoteChanges();
    setRemoteChange(false);
    setRollbacks((n) => n + 1); // remount so forms re-read the refreshed data
  }
  useEffect(() => {
    const handler = (e: Event) => {
      setSyncError((e as CustomEvent<string>).detail);
      setRollbacks((n) => n + 1); // remount the page so forms re-read the restored data
    };
    window.addEventListener("buhle-sync-error", handler);
    return () => window.removeEventListener("buhle-sync-error", handler);
  }, []);
  return (
    <div className="app-gradient-bg min-h-screen">
      <DemoBanner />
      {syncError && (
        <div role="alert" className="flex items-center justify-between gap-4 bg-rose-600 px-4 py-2 text-sm text-white">
          <span>{syncError}</span>
          <button onClick={() => setSyncError(null)} className="rounded-full border border-white/40 px-3 py-0.5 text-xs">
            Dismiss
          </button>
        </div>
      )}
      {remoteChange && (
        <div role="status" className="flex items-center justify-between gap-4 bg-butter px-4 py-2 text-sm text-ink">
          <span>Someone else has updated this data. Any unsaved text in a form will be cleared when you load the latest.</span>
          <button onClick={showLatest} className="shrink-0 rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">
            Show latest
          </button>
        </div>
      )}
      <TopNav />
      <main key={rollbacks} className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
