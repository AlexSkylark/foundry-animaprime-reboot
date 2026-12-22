/**
 * What an actor gets as it is created, on the client that creates it and in the same write. A file of its own in the
 * build, loaded by `AnimaPrimeActor#_preCreate`; it imports nothing, see there.
 */

/**
 * @param {string} type  Of the actor.
 * @param {typeof import("../rules/sides.mjs").dispositionOf} dispositionOf
 */
function tokenDefaults(type, dispositionOf) {
  const isAdversity = type === "adversity";
  return {
    displayName: CONST.TOKEN_DISPLAY_MODES.HOVER,
    /** Several tokens of one adversity are several beings; every other actor is one, wherever it stands. */
    actorLink: !isAdversity,
    disposition: dispositionOf(isAdversity ? "hostile" : "friendly"),
  };
}

/**
 * Completes an actor that is about to be created. What its data already says about the token stays, so a copy or an
 * import keeps its own settings.
 *
 * An actor of the world without cards gets the mark `isNew`: the GM's client then gives it the basic ones (see
 * `settleActor` in src/net/basic-actions.mjs), at once or when a GM is there again.
 * @param {Actor} actor  Not written yet.
 * @param {object} data  What the creator asked for, as `_preCreate` gets it.
 * @param {typeof import("../rules/sides.mjs").dispositionOf} dispositionOf
 */
export function prepareNew(actor, data, dispositionOf) {
  const defaults = tokenDefaults(actor.type, dispositionOf);
  const prototypeToken = foundry.utils.mergeObject(defaults, data.prototypeToken, { insertKeys: false });
  actor.updateSource({ prototypeToken });

  const hasCards = actor.items.some(({ isAction }) => isAction);
  if (actor.pack || actor.type === "goal" || hasCards) return;
  actor.updateSource({ flags: { [game.system.id]: { isNew: true } } });
}
