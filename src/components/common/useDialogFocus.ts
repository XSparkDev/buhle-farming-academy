import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Confirmations sit outside every dialog but belong to its Tab cycle. */
const toastControls = () =>
  Array.from(document.querySelectorAll<HTMLElement>("[data-toast-region] button:not([disabled])"));

/** Open dialogs, newest last: only the top one steers keys pressed outside it. */
const openDialogs: { current: HTMLDivElement | null }[] = [];

interface TabKey {
  key: string;
  shiftKey: boolean;
  defaultPrevented: boolean;
  preventDefault: () => void;
}

function trapTab(event: TabKey, dialog: HTMLElement) {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const inside = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
  const toasts = toastControls();
  const cycle = [...inside, ...toasts];
  if (cycle.length === 0) {
    event.preventDefault();
    return;
  }
  const active = document.activeElement as HTMLElement | null;
  const move = (target: HTMLElement) => {
    event.preventDefault();
    target.focus();
  };

  // Just after an action that offered Undo, one Tab goes straight to it.
  const undo = document.querySelector<HTMLElement>("[data-toast-region] [data-toast-action]");
  const nowhere = !active || active === document.body || active === dialog;
  if (undo && !event.shiftKey && (nowhere || active?.hasAttribute("data-tab-to-toast"))) return move(undo);

  const at = active ? cycle.indexOf(active) : -1;
  if (at === -1) {
    // On something that is not a tab stop. Inside the dialog the browser knows
    // what comes next; anywhere else, come back in.
    if (!nowhere && dialog.contains(active)) return;
    return move(event.shiftKey ? cycle[cycle.length - 1] : cycle[0]);
  }
  // The browser handles ordinary steps within the dialog. Its edges, and every
  // step into, through or out of the confirmations, are ours.
  const next = cycle[(at + (event.shiftKey ? -1 : 1) + cycle.length) % cycle.length];
  const ordinary =
    at < inside.length && cycle.indexOf(next) < inside.length && Math.abs(cycle.indexOf(next) - at) === 1;
  if (!ordinary) move(next);
}

/** Moves focus into a dialog when it opens, keeps Tab inside it and the
 *  confirmations it raised, and hands focus back to whatever opened it. */
export function useDialogFocus(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    if (ref.current && !ref.current.contains(document.activeElement)) ref.current.focus();

    openDialogs.push(ref);
    // Keys pressed on a confirmation, or with focus lost, never reach the
    // dialog's own handler.
    const outside = (event: KeyboardEvent) => {
      const dialog = ref.current;
      if (!dialog || openDialogs.at(-1) !== ref || dialog.contains(event.target as Node)) return;
      // A confirm box on top runs its own trap.
      if (document.querySelector('[role="alertdialog"][aria-modal="true"]')) return;
      trapTab(event, dialog);
    };
    document.addEventListener("keydown", outside);

    return () => {
      document.removeEventListener("keydown", outside);
      openDialogs.splice(openDialogs.lastIndexOf(ref), 1);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  function onKeyDown(event: ReactKeyboardEvent) {
    // A dialog stacked on this one runs its own trap and has already acted.
    if (ref.current) trapTab(event, ref.current);
  }

  return { ref, onKeyDown };
}
