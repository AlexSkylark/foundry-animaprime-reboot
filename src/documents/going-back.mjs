/** The question before a GM goes back to a turn (rules-spec Q70). A file of its own, for only a GM ever needs it. */

/**
 * @param {(import("./units.mjs").Unit|null)[]} units  The one that will be acting again, and those whose turns are undone, in
 *   the order in which they began. null for one that is gone.
 * @param {typeof import("./units.mjs").nameOf} nameOf  Handed over: an import would split what everybody loads.
 * @returns {Promise<boolean>}
 */
export async function isSure(units, nameOf) {
  const say = (key, data) => game.i18n.localize(`ANIMAPRIME.Turn.Rewind.${key}`, data);
  const [name, ...turns] = units.map((unit) => (unit ? nameOf(unit) : game.i18n.localize("ANIMAPRIME.Card.Unknown")));
  const names = game.i18n.getListFormatter().format(turns);
  const texts = [say("Text", { name }), say("Turns", { count: turns.length, names }), say("Stays")];
  return Boolean(
    await foundry.applications.api.DialogV2.confirm({
      window: { icon: "fa-solid fa-clock-rotate-left", title: "ANIMAPRIME.Turn.Rewind.Title" },
      content: texts.map((text) => `<p>${foundry.utils.escapeHTML(text)}</p>`).join(""),
      modal: true,
    }),
  );
}
