/** For lists whose "+ Add" button sits underneath them: once the new row has
 *  rendered, bring the button (and so the row just above it) into view. */
export function revealAddedRow(button: HTMLElement) {
  window.setTimeout(() => {
    if (typeof button.scrollIntoView === "function") button.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 0);
}
