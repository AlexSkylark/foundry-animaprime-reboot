/** The question before a GM goes back to a turn (rules-spec Q70). A file of its own, for only a GM ever needs it. */

/** The name on the last card of a unit that is gone. A card has the uuid of its token, with which that of a copy begins. */
const nameInChat = (id) =>
  game.messages.contents.findLast(
    ({ speaker, system: { unit, actor } = {} }) =>
      speaker.alias && ([unit, actor].includes(id) || id.startsWith(`${unit}.`)),
  )?.speaker.alias;

/**
 * @param {string[]} ids  The unit that will be acting again, and those whose turns are undone, in the order in which these
 *   began.
 * @param {boolean} isRestart  Whether it is acting now.
 * @param {(id: string) => string|null} nameOf  Handed over, for an import would split what everybody loads. null for a unit
 *   that is gone.
 * @returns {object} what `isSure` asks
 */
export function questionOf(ids, isRestart, nameOf) {
  const say = (key, data) => game.i18n.localize(`ANIMAPRIME.Turn.Rewind.${key}`, data);
  const nameFor = (id) => nameOf(id) ?? nameInChat(id) ?? say("Left");
  const [name, ...turns] = ids.map(nameFor);
  const count = turns.length;
  // Each unit once, however many of the turns are its own.
  const names = game.i18n.getListFormatter().format([...new Set(ids.slice(1))].map(nameFor));
  const kind = isRestart ? "Restart" : "Back";
  const texts = [
    say(`${kind}.Text`, { name }),
    say(`Turns.${count === 1 ? "one" : "other"}`, { count, names }),
    say("Stays"),
  ];
  return {
    window: { icon: "fa-solid fa-clock-rotate-left", title: `ANIMAPRIME.Turn.Rewind.${kind}.Title` },
    content: texts.map((text) => `<p>${foundry.utils.escapeHTML(text)}</p>`).join(""),
    yes: `ANIMAPRIME.Turn.Rewind.${kind}.Yes`,
    modal: true,
  };
}
