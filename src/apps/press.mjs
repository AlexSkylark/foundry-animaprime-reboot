/**
 * Lets a window wait with its drawing until the mouse is let go. A field tells of what was typed when it is left, which is
 * as another control is pressed: drawn at once, that control is another one, or stands elsewhere, before the button of the
 * mouse is up, and the browser makes no click of it.
 * @param {HTMLElement} element
 * @returns {(act: () => void) => void}  Does it now, or after the click when something in the element is being pressed.
 */
export function watchPress(element) {
  /** What waits, while something is pressed. */
  let waiting = null;
  const onPress = () => {
    if (waiting) return;
    waiting = [];
    // Popped out or not, at this moment.
    const view = element.ownerDocument.defaultView;
    const listening = new AbortController();
    const release = ({ type, buttons }) => {
      // The mouse is moved with a button down.
      if (type === "pointermove" && buttons) return;
      listening.abort();
      const acts = waiting;
      waiting = null;
      // The click comes within the same task as the release.
      view.setTimeout(() => acts.forEach((act) => act()));
    };
    // Browsers do not tell of the release of a scrollbar, so whatever comes next counts as one.
    for (const type of ["pointerup", "pointercancel", "pointermove", "keydown"])
      view.addEventListener(type, release, { capture: true, signal: listening.signal });
  };
  element.addEventListener("pointerdown", onPress, { capture: true });
  return (act) => (waiting ? waiting.push(act) : act());
}
