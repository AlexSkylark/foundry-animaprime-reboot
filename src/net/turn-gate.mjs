/**
 * Whether a unit may use a card now: its turn, and how often the card was used (rules-spec §7 and §8). The player's client
 * asks before its dialog, the GM's client before it rolls.
 */
import { unitOfCombatant } from "../documents/units.mjs";
import { isUsedUp } from "../rules/use-limits.mjs";

const TURN = "ANIMAPRIME.Turn.";

/** The fights a unit is in, hidden or not. On which scene, or whether anybody looks at them, does not matter. */
const fightsOf = (unit) =>
  game.combats.contents.filter(
    ({ system, combatants }) => system.hasBegun && combatants.some((one) => unitOfCombatant(one)?.id === unit.id),
  );

const useIn = ({ system }, acting, item) => ({ item: item.uuid, round: system.round, turn: acting.id });

/** @returns {import("./action-checks.mjs").Notice|null} */
function refusalIn(fight, unit, item) {
  const acting = fight.actingUnit;
  // Neither has a name in the text: the acting unit may be hidden from the one who reads it.
  if (!acting) return { key: `${TURN}NobodyActs` };
  if (item.type !== "reaction" && acting.id !== unit.id) return { key: `${TURN}SomebodyElse` };
  const { useLimit } = item.system;
  if (!isUsedUp(useLimit, fight.system.uses, useIn(fight, acting, item))) return null;
  return { key: `${TURN}UsedUp.${useLimit.per}`, data: { name: item.name, times: useLimit.times } };
}

/**
 * A unit that is in no fight may use its cards freely. One that is in two may, as soon as one of them lets it.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  One of its action cards.
 * @returns {import("./action-checks.mjs").Notice|null} why not
 */
export function mayActNow(unit, item) {
  const refusals = fightsOf(unit).map((fight) => refusalIn(fight, unit, item));
  return refusals.every(Boolean) ? (refusals[0] ?? null) : null;
}

/**
 * What to write, together with the action, so that the use of a limited card counts.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  That `mayActNow` lets pass.
 * @returns {{ document: Combat, update: object }[]}  For `applyChanges`.
 */
export function recordUse(unit, item) {
  if (item.system.useLimit.times === null) return [];
  return fightsOf(unit)
    .filter((fight) => !refusalIn(fight, unit, item))
    .map((fight) => {
      const uses = [...fight.system.uses, useIn(fight, fight.actingUnit, item)];
      return { document: fight, update: { "system.uses": uses } };
    });
}
