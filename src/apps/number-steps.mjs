/**
 * The − and + beside a number that is typed, in the windows of the back office. They are for the mouse alone and not there for
 * anybody else, as those the browser draws: in the field itself, arrow up and down do the same.
 *
 * In the page: `[data-number]` around `ap-spin`, the field and `ap-spin`, with the least and the most in data-least and
 * data-most, where there are any.
 */

/** One more or less than what is typed. What is no number counts as 0. */
export function stepped(typed, by, { least = -999999, most = 999999 } = {}) {
  const now = Number(typed.trim().replace("−", "-").replace(",", ".")) || 0;
  // 0.1 + 1 and the like.
  const next = Number(Math.min(most, Math.max(least, now + by)).toFixed(6));
  return typed.includes(",") ? String(next).replace(".", ",") : String(next);
}

/** As if it had been typed. */
function step(holder, by) {
  const field = holder.querySelector("input");
  const { least, most } = holder.dataset;
  const value = stepped(field.value, by, {
    least: least ? Number(least) : undefined,
    most: most ? Number(most) : undefined,
  });
  if (field.disabled || value === field.value) return;
  field.value = value;
  for (const event of ["input", "change"]) field.dispatchEvent(new Event(event, { bubbles: true }));
}

/** @param {HTMLElement} element  Of a window. What is drawn in it later counts too. */
export function watchNumbers(element) {
  const spinOf = ({ target }) => target.closest("[data-spin]");
  // Whoever is typing goes on typing. After `watchPress`, which listens for the press before.
  element.addEventListener("mousedown", (event) => spinOf(event) && event.preventDefault());
  // Before the script editor, which keeps its events for itself.
  element.addEventListener(
    "click",
    (event) => {
      const spin = spinOf(event);
      if (spin) step(spin.closest("[data-number]"), Number(spin.dataset.by));
    },
    { capture: true },
  );
  element.addEventListener("keydown", (event) => {
    const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    const { target } = event;
    // The browser does it for one of type "number".
    if (!by || !target.matches('[data-number] input[type="text"]')) return;
    event.preventDefault();
    step(target.closest("[data-number]"), by);
  });
}
