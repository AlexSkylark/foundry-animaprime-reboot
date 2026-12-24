/**
 * A list below a text field, to choose what is written in it. The field stays free: whatever is typed is as good. The list
 * is in the browser's top layer and hangs on the field by CSS (office.css), so no window cuts it off.
 *
 * Down and up go through the list, Enter takes one, Escape closes the list and not the window.
 */

/**
 * @param {HTMLInputElement} input
 * @param {object} options
 * @param {(text: string) => { name: string, note: string }[]} options.find  What fits; "" for everything.
 * @param {(input: HTMLInputElement, name: string) => void} options.take
 * @param {string} options.label  Of the list.
 */
export function suggest(input, { find, take, label }) {
  const list = input.ownerDocument.createElement("ul");
  Object.assign(list, {
    className: "office__suggestions ap-scroll",
    popover: "manual",
    id: `${input.name}-names`,
    role: "listbox",
  });
  list.ariaLabel = label;
  input.after(list);
  const attributes = {
    role: "combobox",
    "aria-autocomplete": "list",
    "aria-controls": list.id,
    "aria-expanded": "false",
  };
  for (const [name, value] of Object.entries(attributes)) input.setAttribute(name, value);
  let at = -1;

  const isOpen = () => list.matches(":popover-open");
  function close() {
    if (isOpen()) list.hidePopover();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function open(text) {
    const rows = find(text).map(({ name, note }, i) => {
      const row = list.ownerDocument.createElement("li");
      Object.assign(row, { id: `${list.id}-${i}`, role: "option" });
      row.dataset.name = name;
      row.append(name, Object.assign(list.ownerDocument.createElement("small"), { textContent: note }));
      return row;
    });
    at = -1;
    list.replaceChildren(...rows);
    if (!rows.length) return close();
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", "true");
    if (!isOpen()) list.showPopover({ source: input });
    list.scrollTop = 0;
    return undefined;
  }
  function go(by) {
    const { length } = list.children;
    list.children[at]?.removeAttribute("aria-selected");
    at = at < 0 && by < 0 ? length - 1 : (at + by + length) % length;
    const row = list.children[at];
    row.ariaSelected = "true";
    row.scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", row.id);
  }
  function choose(row) {
    close();
    take(input, row.dataset.name);
  }

  input.addEventListener("focus", () => open(""));
  input.addEventListener("click", () => isOpen() || open(""));
  input.addEventListener("input", ({ isTrusted }) => isTrusted && open(input.value));
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!isOpen()) open("");
      if (isOpen()) go(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && isOpen() && at >= 0) choose(list.children[at]);
    else if (event.key === "Escape" && isOpen()) {
      close();
      event.stopPropagation();
    } else return;
    event.preventDefault();
  });
  // The field keeps the focus. A press on the bar at the side scrolls.
  list.addEventListener("mousedown", (event) => event.preventDefault());
  list.addEventListener("click", ({ target }) => {
    const row = target.closest("li");
    if (row) choose(row);
  });
}
