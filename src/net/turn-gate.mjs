/**
 * Whether a unit may use a card now: in a fight, when it still stands, in its turn, and not more often than the card allows
 * (rules-spec §7 and §8). The player's client asks before its dialog, the GM's client before it rolls.
 */
import { fightsOf, isFallen } from "../documents/units.mjs";
import { isUsedUp } from "../rules/use-limits.mjs";

const TURN = "ANIMAPRIME.Turn.";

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
 * Cards are for fights only. In two fights at once, each of them has to let the unit: otherwise a player could join a
 * second one to act out of turn in the first.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  One of its action cards.
 * @returns {import("./action-checks.mjs").Notice|null} why not
 */
export function mayActNow(unit, item) {
  const fights = fightsOf(unit);
  if (!fights.length) return { key: `${TURN}NoFight` };
  if (isFallen(unit)) return { key: `${TURN}KnockedOut` };
  return fights.map((fight) => refusalIn(fight, unit, item)).find(Boolean) ?? null;
}

/**
 * What to write, together with the action, so that the use of a limited card counts.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  That `mayActNow` lets pass.
 * @returns {{ document: Combat, update: object }[]}  For `applyChanges`.
 */
export function recordUse(unit, item) {
  if (item.system.useLimit.times === null) return [];
  return fightsOf(unit).map((fight) => {
    const uses = [...fight.system.uses, useIn(fight, fight.actingUnit, item)];
    return { document: fight, update: { "system.uses": uses } };
  });
}
