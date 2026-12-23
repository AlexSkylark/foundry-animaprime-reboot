/**
 * What may set off a card that fires by itself (rules-spec §7). Every client has this; what follows is in chain.mjs.
 */

/**
 * What the GM may write on a card. `on` is the event that sets it off, `whose` to whom that has to happen: the unit with the
 * card, or another one of its side.
 */
export const TRIGGERS = /** @type {const} */ ([
  { id: "turnStart", on: "turnStart", whose: "own" },
  { id: "roundEnd", on: "roundEnd", whose: "any" },
  { id: "struck", on: "struck", whose: "own" },
  { id: "wounded", on: "wounded", whose: "own" },
  { id: "defeated", on: "defeated", whose: "own" },
  { id: "allyWounded", on: "wounded", whose: "ally" },
  { id: "allyDefeated", on: "defeated", whose: "ally" },
]);
export const TRIGGER_IDS = TRIGGERS.map(({ id }) => id);

/** Those that some unit has caused. */
export const CAUSED_TRIGGERS = TRIGGER_IDS.filter((id) => id !== "turnStart" && id !== "roundEnd");
