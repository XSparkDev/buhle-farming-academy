import { useEffect, useRef, useState } from "react";

/**
 * Closing a submission keeps its working draft for the session.
 *
 * The close runs one render later, so a record saved by the "Save" choice on the
 * way out is already part of the draft that gets kept. `draft` is null when
 * nothing was changed, and after a submission, so neither stores anything.
 */
export function useCloseKeepingDraft<T>(draft: T | null, keep: (draft: T) => void, finish: () => void) {
  const [request, setRequest] = useState(0);
  const latest = useRef({ draft, keep, finish });
  useEffect(() => {
    latest.current = { draft, keep, finish };
  });
  useEffect(() => {
    if (request === 0) return;
    const current = latest.current;
    if (current.draft) current.keep(current.draft);
    current.finish();
  }, [request]);
  return () => setRequest((count) => count + 1);
}
