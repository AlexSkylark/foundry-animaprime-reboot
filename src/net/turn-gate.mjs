/**
 * Whether a unit may use a card now: in a fight, when it still stands, in its turn, not more often than the card allows, and
 * with its armed boost (rules-spec §7 and §8). The player's client asks before its dialog, the GM's client before it rolls.
 */
import { fightsOf, isFallen } from "../documents/units.mjs";
import { goesWithoutAction, hasActed, takesTurn } from "../rules/turn-actions.mjs";
import { actionsAllowed, turnKey } from "../rules/turn-order.mjs";
import { isUsedUp } from "../rules/use-limits.mjs";

/**
 * @typedef {object} ArmedBoost  A boost that is paid and waits for its unit's next action.
 * @property {string} id      Of the request that armed it, and so of its card in the chat.
 * @property {string} unit    Whose it is, by `unit.id`.
 * @property {string} item    Uuid of the card.
 * @property {number} charge  What was paid.
 * @property {number} round   Of the fight it is in, when it was armed.
 */

const TURN = "ANIMAPRIME.Turn.";
const BOOST = "ANIMAPRIME.Boost.";

/** How a use of a card in the turn in progress is written down. */
export const useIn = ({ system: { round, turn } }, item) => ({ item: item.uuid, round, turn: turnKey(turn) });

/**
 * One card that takes the turn for each turn, of which a unit may have several (Q65), or as many as cards allow it.
 * @returns {import("./action-checks.mjs").Notice|null}
 */
function actionRefusal({ system: { actions, turn } }, { name, type, system }) {
  const isBoost = type === "boost";
  if (isBoost ? goesWithoutAction(system.actionTypes) : !takesTurn(type)) return null;
  if (!hasActed(actions, turnKey(turn), actionsAllowed(turn))) return null;
  return isBoost ? { key: `${BOOST}TooLate`, data: { name } } : { key: `${TURN}ActionUsed` };
}

/** @returns {import("./action-checks.mjs").Notice|null} */
function refusalIn(fight, unit, item, isInSeveral) {
  const acting = fight.actingUnit;
  if (acting?.id !== unit.id) {
    const isNew = fight.system.turn.joined.includes(unit.id);
    if (!acting || isNew || item.type !== "reaction") {
      // It may be the turn of this very unit in the fight that the player looks at.
      if (isInSeveral) return { key: `${TURN}SeveralFights` };
      // No text names the acting unit: it may be hidden from the one who reads it.
      return { key: TURN + (isNew ? "Blocked.joined" : acting ? "SomebodyElse" : "NobodyActs") };
    }
  }
  const { useLimit } = item.system;
  if (isUsedUp(useLimit, fight.system.uses, useIn(fight, item)))
    return { key: `${TURN}UsedUp.${useLimit.per}`, data: { name: item.name, times: useLimit.times } };
  return actionRefusal(fight, item);
}

/**
 * The boost a unit has armed, in whatever fight.
 * @param {{ id: string }} unit
 * @returns {ArmedBoost|null}
 */
export const armedBoostOf = ({ id }) =>
  game.combats.contents.flatMap(({ system }) => system.boosts).find(({ unit }) => unit === id) ?? null;

const isFor = ({ system: { actionTypes } }, type) => !actionTypes.size || actionTypes.has(type);

/**
 * The boost that using this card would use up. A reaction it is not for leaves it armed (Q62), also when its card is gone.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item|null} item
 * @returns {ArmedBoost|null}
 */
export function armedBoostFor(unit, item) {
  const armed = armedBoostOf(unit);
  if (!armed || item?.type !== "reaction") return armed;
  const boost = unit.actor.items.find(({ uuid }) => uuid === armed.item);
  return boost && isFor(boost, "reaction") ? armed : null;
}

/** Until its next action a unit may use only what its armed boost is for, and reactions, but no second boost. */
function boostRefusal(unit, { type }) {
  const armed = armedBoostOf(unit);
  // Reactions are the GM's affair, whatever became of the boost (Q63).
  if (!armed || type === "reaction") return null;
  const boost = unit.actor.items.find(({ uuid }) => uuid === armed.item);
  if (!boost) return { key: `${BOOST}CardGone` };
  const { name } = boost;
  if (type === "boost") return { key: `${BOOST}OnlyOne`, data: { name } };
  return isFor(boost, type) ? null : { key: `${BOOST}NotFor`, data: { name } };
}

/**
 * Cards are for fights only. In two fights at once, each of them has to let the unit: otherwise the second one would be a
 * way to act out of turn in the first.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  One of its action cards.
 * @returns {import("./action-checks.mjs").Notice|null} why not
 */
export function mayActNow(unit, item) {
  // Otherwise one without a cost could be used without end between two events.
  // eslint-disable-next-line no-restricted-syntax -- a player who empties it is refused with the card, see `requireTrustedCards`
  if (item.system.fires) return { key: `${TURN}FiresAlone`, data: { name: item.name } };
  const fights = fightsOf(unit);
  if (!fights.length) {
    const isWaiting = game.combats.contents.some((fight) => fight.system.hasBegun && fight.findUnit(unit.id));
    return { key: TURN + (isWaiting ? "Blocked.unknownCombatant" : "NoFight") };
  }
  if (isFallen(unit)) return { key: `${TURN}KnockedOut` };
  return (
    fights.map((fight) => refusalIn(fight, unit, item, fights.length > 1)).find(Boolean) ?? boostRefusal(unit, item)
  );
}
