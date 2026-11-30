import { useDataNote } from "../../data/useDataNote";

export function DemoBanner() {
  const { isReal } = useDataNote();
  return isReal ? (
    <div className="bg-emerald-800 px-4 py-1.5 text-center text-xs font-medium text-white">
      REAL DATA - only what you enter is shown. It is not saved to the database yet: refreshing the page clears it.
    </div>
  ) : (
    <div className="bg-ink px-4 py-1.5 text-center text-xs font-medium text-butter">
      DEMO / SAMPLE DATA - for demonstration purposes only. Not Buhle Farmers Academy's real performance figures.
    </div>
  );
}
