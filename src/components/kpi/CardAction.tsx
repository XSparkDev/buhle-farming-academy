import { Link } from "react-router-dom";

const SURFACE =
  "absolute inset-0 z-[1] cursor-pointer rounded-3xl outline-none ring-butter-dark transition hover:bg-butter/[0.06] hover:ring-2 focus-visible:ring-2";

/** Makes a whole card clickable by laying one control over it. The card must be
 *  positioned, and anything with its own hover tip sits above with z-[2], so
 *  no control is ever nested inside another. */
export function CardAction({ label, to, onOpen }: { label: string; to?: string; onOpen?: () => void }) {
  return to ? (
    <Link to={to} aria-label={label} title={label} className={SURFACE} />
  ) : (
    <button type="button" aria-label={label} title={label} onClick={onOpen} className={SURFACE} />
  );
}
