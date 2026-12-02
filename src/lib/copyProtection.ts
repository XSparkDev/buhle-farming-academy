/**
 * Text copy protection.
 *
 * Stops the text on screen being selected (see index.css), copied, cut, dragged
 * out or reached through the right-click menu. Form fields are left alone, so
 * people can still edit and paste what they type, as is anything marked
 * `data-allow-copy`.
 *
 * It deters casual copying. It is not a security control: someone who can read
 * a page can still screenshot it, print it or read it with browser tools. Who
 * may see what is decided by sign-in and the database rules.
 */
const ALLOWED = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-allow-copy]';

const BLOCKED_EVENTS = ["copy", "cut", "contextmenu", "dragstart"] as const;

function mayCopy(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  // A selection or drag can start on the text itself rather than its element.
  const element = target instanceof Element ? target : target.parentElement;
  return Boolean(element?.closest(ALLOWED));
}

function block(event: Event) {
  if (!mayCopy(event.target)) event.preventDefault();
}

/** Starts protecting a document. Returns the function that stops it. */
export function installCopyProtection(doc: Document): () => void {
  // Capture phase, so a component that stops propagation cannot get round it.
  for (const type of BLOCKED_EVENTS) doc.addEventListener(type, block, true);
  return () => {
    for (const type of BLOCKED_EVENTS) doc.removeEventListener(type, block, true);
  };
}
