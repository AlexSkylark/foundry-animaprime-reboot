/** Units as the plain values src/net/action-logic.mjs works with, and its answer back as what `applyChanges` writes. */
import { conditionsOf } from "../data/actor-models.mjs";
import { isFallen, nameOf, uuidOfUnit, worldActorOf } from "../documents/units.mjs";

/** Where each number is stored, below `system`. An actor has only some of them. */
const FIELDS = {
  strikeDice: "strikeDice",
  chargeDice: "chargeDice",
  threatDice: "threatDice",
  edgeDice: "edgeDice",
  guardDice: "guardDice",
  actionDice: "actionDice",
  counter: "counter.value",
  wounds: "health.value",
  reroll: "reroll",
  progressDice: "progressDice",
  completed: "completed",
  completions: "completions",
};

/**
 * What can be written is read as it is stored: an active effect that adds to a pool would otherwise be written into it,
 * and add again on top. What an action only reads counts with its effects.
 * @param {import("../documents/units.mjs").Unit} unit
 * @returns {import("./action-checks.mjs").Being}
 */
export function describeBeing(unit) {
  const { id, actor, token, side, role } = unit;
  const { type, system, _source, items } = actor;
  const stored = Object.entries(FIELDS).map(([pool, path]) => [pool, foundry.utils.getProperty(_source.system, path)]);
  const { defense, powerScale, difficulty, repeatable } = system;
  return {
    id,
    unit: uuidOfUnit(unit),
    actor: worldActorOf(unit),
    name: nameOf(unit),
    // Everybody knows the characters, seen or not.
    isHidden: type !== "character" && Boolean(token?.hidden),
    type,
    side,
    role,
    isFallen: isFallen(unit),
    pools: Object.fromEntries(stored.filter(([, value]) => value !== undefined)),
    conditions: conditionsOf(actor),
    ...{ defense, powerScale, maxWounds: system.health?.max, difficulty, repeatable },
    resistances: items
      .filter((item) => item.type === "resistance")
      .map((item) => ({ name: item.name, rating: item.system.rating })),
  };
}

/**
 * An action card as plain values.
 * @param {Item} item
 * @returns {import("./action-checks.mjs").Card}
 */
export function describeCard(item) {
  const { uuid, name, img, type, system } = item;
  const { cost, roll, sdl: strikeDiceLimit, targets: maxTargets, damage, gainTable: gain, basicManeuver } = system;
  const { raisesFallen } = system;
  const card = {
    uuid,
    name,
    img,
    type,
    cost,
    strikeDiceLimit,
    maxTargets,
    damage,
    gain,
    isBasicManeuver: basicManeuver,
    raisesFallen,
  };
  return roll === undefined ? card : { ...card, roll: readRoll(system) };
}

function readRoll(system) {
  try {
    return system.parsedRoll;
  } catch {
    // Free text on the card, so it may be anything.
    return null;
  }
}

/**
 * @param {import("./action-logic.mjs").BeingChange[]} changes
 * @param {import("../documents/units.mjs").Unit[]} units  All those of the action.
 * @returns {{ changes: { document: Document, update: object }[], others: object[] }}  For `applyChanges`.
 */
export function writesFor(changes, units) {
  const actors = new Map(units.map(({ id, actor }) => [id, actor]));
  const writes = { changes: [], others: [] };
  for (const { id, pools, ended } of changes) {
    const document = actors.get(id);
    const update = Object.fromEntries(Object.entries(pools).map(([pool, value]) => [`system.${FIELDS[pool]}`, value]));
    if (Object.keys(update).length) writes.changes.push({ document, update });
    endConditions(document, ended, writes);
  }
  return writes;
}

/**
 * An effect ends with the last condition it gives. One that comes with an item is part of that item and stays, as do
 * effects that are switched off.
 */
function endConditions(actor, ended, writes) {
  const ids = [];
  for (const effect of actor.effects) {
    if (!effect.active || !ended.some((id) => effect.statuses.has(id))) continue;
    const statuses = [...effect.statuses].filter((id) => !ended.includes(id));
    if (statuses.length) writes.changes.push({ document: effect, update: { statuses } });
    else ids.push(effect.id);
  }
  if (ids.length) writes.others.push({ action: "delete", documentName: "ActiveEffect", parent: actor, ids });
}
