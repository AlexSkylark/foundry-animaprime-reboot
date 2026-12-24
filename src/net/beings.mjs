/** Units and cards as the plain values src/net/action-logic.mjs works with. Its answer goes back through writes.mjs. */
import { SYSTEM_ID } from "../config/constants.mjs";
import { conditionsOf } from "../data/actor-models.mjs";
import { changeOf } from "../documents/once.mjs";
import { isFallen, nameOf, uuidOfUnit, worldActorOf } from "../documents/units.mjs";
import { parseRollNotation } from "../rules/dice.mjs";
import { POOL_PATHS } from "./pools.mjs";

/**
 * What can be written is read as it is stored: an active effect that adds to a pool would otherwise be written into it,
 * and add again on top. What an action only reads counts with its effects.
 * @param {import("../documents/units.mjs").Unit} unit
 * @returns {import("./action-checks.mjs").Being}
 */
export function describeBeing(unit) {
  const { id, actor, token, side, role } = unit;
  const { type, system, _source, items } = actor;
  const stored = Object.entries(POOL_PATHS).map(([pool, path]) => [
    pool,
    foundry.utils.getProperty(_source.system, path),
  ]);
  const { defense, powerScale, difficulty, repeatable } = system;
  return {
    id,
    unit: uuidOfUnit(unit),
    actor: worldActorOf(unit),
    name: nameOf(unit),
    // Everybody knows the characters, seen or not.
    isHidden: type !== "character" && Boolean(token?.hidden),
    isPlayers: actor.hasPlayerOwner,
    type,
    side,
    role,
    isFallen: isFallen(unit),
    pools: Object.fromEntries(stored.filter(([, value]) => value !== undefined)),
    conditions: conditionsOf(actor),
    sources: actor.appliedEffects.map(({ statuses, flags }) => ({ statuses, lasts: flags[SYSTEM_ID]?.lasts })),
    ...{ defense, powerScale, maxWounds: system.health?.max, maxFocus: system.actionDiceMax, difficulty, repeatable },
    resistances: items
      .filter((item) => item.type === "resistance")
      .map((item) => ({ name: item.name, rating: item.system.rating })),
  };
}

/**
 * An action card as plain values. The GM's client asks `requireTrustedCards` or `isTrusted` before it goes by one.
 * @param {Item} item
 * @param {import("../documents/once.mjs").Change} [change]  What the GM changed for this use, by default for the next one.
 * @returns {import("./action-checks.mjs").Card}
 */
export function describeCard(item, change = changeOf(item) ?? {}) {
  const { uuid, name, img, type, system } = item;
  /* eslint-disable no-restricted-syntax -- see above */
  const { cost, roll, sdl: strikeDiceLimit, targets: maxTargets, damage, gainTable: gain, basicManeuver } = system;
  const { raisesFallen, targetSide } = system;
  /* eslint-enable no-restricted-syntax */
  const card = {
    uuid,
    name,
    img,
    type,
    cost: change.cost ?? cost,
    strikeDiceLimit: change.sdl ?? strikeDiceLimit,
    maxTargets: change.targets ?? maxTargets,
    damage: change.damage ?? damage,
    gain: change.gain ? Object.fromEntries(Array.from(change.gain, (given, i) => [i + 1, Number(given)])) : gain,
    isBasicManeuver: basicManeuver,
    raisesFallen: change.raisesFallen ?? raisesFallen,
    targetSide: change.targetSide ?? targetSide,
  };
  return roll === undefined ? card : { ...card, roll: readRoll(system, change.roll) };
}

function readRoll(system, changed) {
  try {
    return (changed ?? null) === null ? system.parsedRoll : parseRollNotation(changed);
  } catch {
    // Free text on the card, so it may be anything.
    return null;
  }
}
