/**
 * Whether a unit may use a card now: in a fight, when it still stands, in its turn, not more often than the card allows, and
 * with its armed boost (rules-spec §7 and §8). The player's client asks before its dialog, the GM's client before it rolls.
 */
import { fightsOf, isFallen } from "../documents/units.mjs";
import { goesWithoutAction, hasActed, takesTurn } from "../rules/turn-actions.mjs";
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

const useIn = ({ system }, acting, item) => ({ item: item.uuid, round: system.round, turn: acting.id });

/** How many cards that take the turn may be used in one (Q65). */
const ACTIONS_ALLOWED = 1;

/** @returns {import("./action-checks.mjs").Notice|null} */
function actionRefusal(fight, acting, { name, type, system }) {
  const isBoost = type === "boost";
  if (isBoost ? goesWithoutAction(system.actionTypes) : !takesTurn(type)) return null;
  if (!hasActed(fight.system.actions, acting.id, ACTIONS_ALLOWED)) return null;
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
  if (isUsedUp(useLimit, fight.system.uses, useIn(fight, acting, item)))
    return { key: `${TURN}UsedUp.${useLimit.per}`, data: { name: item.name, times: useLimit.times } };
  return actionRefusal(fight, acting, item);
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
 * The boost that using this card would use up. A reaction it is not for leaves it armed (Q62).
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item|null} item
 * @returns {ArmedBoost|null}
 */
export function armedBoostFor(unit, item) {
  const armed = armedBoostOf(unit);
  const boost = item?.type === "reaction" && armed && unit.actor.items.find(({ uuid }) => uuid === armed.item);
  return boost && !isFor(boost, item.type) ? null : armed;
}

/** Until its next action a unit may use only what its armed boost is for, and reactions, but no second boost. */
function boostRefusal(unit, { type }) {
  const armed = armedBoostOf(unit);
  if (!armed) return null;
  const boost = unit.actor.items.find(({ uuid }) => uuid === armed.item);
  if (!boost) return { key: `${BOOST}CardGone` };
  const { name } = boost;
  if (type === "boost") return { key: `${BOOST}OnlyOne`, data: { name } };
  return isFor(boost, type) || type === "reaction" ? null : { key: `${BOOST}NotFor`, data: { name } };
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

/**
 * What to write, together with the action, so that it counts: for the use limit of the card, and as the action of the turn.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  That `mayActNow` lets pass.
 * @param {string} card  Id of its card in the chat.
 * @returns {{ document: Combat, update: object }[]}  For `applyChanges`.
 */
export const recordUse = (unit, item, card) =>
  fightsOf(unit).flatMap((fight) => {
    const { uses, actions } = fight.system;
    const use = useIn(fight, fight.actingUnit, item);
    // Apart, for the cards that it sets off may have uses to add.
    return [
      ...(item.system.useLimit.times === null ? [] : [{ document: fight, update: { "system.uses": [...uses, use] } }]),
      ...(takesTurn(item.type)
        ? [{ document: fight, update: { "system.actions": [...actions, { turn: use.turn, card }] } }]
        : []),
    ];
  });

/**
 * What to write when a card that took the action of a turn did nothing after all, so that the turn has it again.
 * @param {string} card  Id of the card in the chat.
 * @returns {{ document: Combat, update: object }[]}
 */
export const freeAction = (card) =>
  game.combats.contents
    .filter(({ system }) => system.actions.some((one) => one.card === card))
    .map((fight) => {
      const left = fight.system.actions.filter((one) => one.card !== card);
      return { document: fight, update: { "system.actions": left } };
    });
