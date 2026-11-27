import { useEffect, useRef, type RefObject } from "react";

/**
 * One Escape key for the whole app. Whatever opened last (a dialog, a nested
 * window, a record in edit mode) is the only thing that reacts, so closing the
 * CSV import can never also close the submission underneath it.
 */
const stack: RefObject<() => void>[] = [];

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  const top = stack.at(-1);
  if (!top) return;
  event.preventDefault();
  top.current();
}

export function useEscape(active: boolean, handler: () => void) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  // Joins the stack once per opening: a new handler identity on every render
  // must not move an older layer back to the top.
  useEffect(() => {
    if (!active) return;
    if (stack.length === 0) document.addEventListener("keydown", onKeyDown);
    stack.push(latest);
    return () => {
      stack.splice(stack.lastIndexOf(latest), 1);
      if (stack.length === 0) document.removeEventListener("keydown", onKeyDown);
    };
  }, [active]);
}
