/**
 * Makes what is on the page say what a new drawing says, with as few changes as possible: elements stay, and with them the
 * keyboard focus, the caret, scroll positions and an open list of choices. Elements are matched by their place.
 * @param {Element} old   On the page.
 * @param {Element} next  A new drawing, which is used up.
 */
export function morph(old, next) {
  const isField = old.nodeName === "INPUT" || old.nodeName === "TEXTAREA";
  // What is being typed stays, unless the drawing has another value than the last one had.
  const isNew = isField && next.defaultValue !== old.defaultValue;
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of [...next.attributes])
    if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  const from = [...old.childNodes];
  const to = [...next.childNodes];
  to.forEach((node, i) => {
    const there = from[i];
    if (!there) old.append(node);
    else if (there.nodeName !== node.nodeName) there.replaceWith(node);
    else if (node.nodeType === 1) morph(there, node);
    else if (there.data !== node.data) there.data = node.data;
  });
  for (const node of from.slice(to.length)) node.remove();
  if (isNew) old.value = old.defaultValue;
  if (old.nodeName === "SELECT") old.selectedIndex = [...old.options].findIndex((option) => option.defaultSelected);
}

/**
 * Takes away the line breaks between the elements of a drawing, which shift the places elements are matched by. A `span`
 * keeps its space: it is a word of a sentence.
 * @param {Element} drawing
 */
export function tidy(drawing) {
  for (const node of [...drawing.childNodes]) {
    if (node.nodeType === 1) tidy(node);
    else if (!node.data.trim() && drawing.nodeName !== "SPAN") node.remove();
  }
  return drawing;
}
