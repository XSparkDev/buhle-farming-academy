import { useEffect, useRef } from "react";

/**
 * Writes part of a section's data without discarding another part.
 *
 * A record, a second list and the summary all live in one section object. When
 * more than one is saved together on the way out of the submission, each write
 * has to build on the one before it rather than on what was last rendered.
 */
export function useSectionChange<T extends object>(data: T, onChange: (data: T) => void) {
  const latest = useRef(data);
  useEffect(() => {
    latest.current = data;
  });
  return (patch: Partial<T>) => {
    latest.current = { ...latest.current, ...patch };
    onChange(latest.current);
  };
}
