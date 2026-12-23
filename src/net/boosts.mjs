/**
 * Armed boosts on the GM's client (rules-spec §7): what one adds to an action, and what is to be written when it is armed,
 * used, lost or given back. Loaded on demand, with what runs scripts and with what moves fights.
 *
 * An armed boost is an entry in `system.boosts` of every fight its unit is in, where no player can write, and its card in
 * the chat waits in the state "pending". The entry decides: a card may be deleted. Both go in one write with whatever ends
 * it, so a boost that is given back cannot be given back again.
 *
 * All that answers with changes answers what `applyChanges` takes. Only one of them may be in a write, for each writes the
 * list as a whole.
 *
 * @typedef {import("./turn-gate.mjs").ArmedBoost} ArmedBoost
 * @typedef {import("../documents/units.mjs").Unit} Unit
 * @typedef {{ document: Document, update: object }[]} Changes
 */
import { distinctUnits, fightsOf, unitById, unitOfCombatant } from "../documents/units.mjs";
import { withoutUse } from "../rules/use-limits.mjs";

const everyFight = () => game.combats.contents;

/** Ends the card of a boost, if it is still there and waiting. @returns {Changes} */
export function endCard(id, state) {
  const message = game.messages.get(id);
  return message?.system.state === "pending" ? [{ document: message, update: { "system.state": state } }] : [];
}

/**
 * Takes boosts out of all fights and ends their cards.
 * @param {(boost: ArmedBoost) => "committed"|"cancelled"|null} fateOf  The state its card ends in; null for one that stays.
 * @returns {Changes}
 */
function takeOut(fateOf) {
  const ended = new Map();
  const changes = [];
  for (const fight of everyFight()) {
    const { boosts } = fight.system;
    const left = boosts.filter((boost) => !fateOf(boost));
    if (left.length < boosts.length) changes.push({ document: fight, update: { "system.boosts": left } });
    for (const boost of boosts) if (fateOf(boost)) ended.set(boost.id, fateOf(boost));
  }
  return [...changes, ...[...ended].flatMap(([id, state]) => endCard(id, state))];
}

/** Its charge, as much as was paid. Nothing when the unit is gone. @returns {Changes} */
function refund({ unit, charge }) {
  const actor = charge ? unitById(unit)?.actor : null;
  if (!actor) return [];
  return [{ document: actor, update: { "system.chargeDice": actor._source.system.chargeDice + charge } }];
}

/* -------------------------------------------- */
/*  In an action                                */
/* -------------------------------------------- */

/**
 * What the scripts of an action need, those of a boost first.
 * @param {object} action
 * @param {typeof import("./scripted-action.mjs").scriptsOf} action.scriptsOf
 * @param {Item} action.item
 * @param {Unit} action.unit
 * @param {{ item: string, name?: string, scripted?: boolean }|null} action.boost  The one that is armed, or the one on the
 *   card of an action that waits.
 * @param {(dice: number, sides: number) => number[]} action.roll
 * @param {(unit: Unit) => import("./action-checks.mjs").Being} action.describe
 * @param {unknown} [action.answers]  To what the scripts ask.
 * @returns {{ scripts: import("./scripted-action.mjs").Scripts|null, fighters: Unit[], boost: object|null }}  `boost` as a
 *   card keeps it.
 */
export function partsOf({ scriptsOf, item, unit, boost, roll, describe, answers }) {
  const boostItem = boost && unit.actor.items.find(({ uuid }) => uuid === boost.item);
  const partOf = ({ name, type: actionType, _source, system: { raisesFallen } }) => ({
    ...{ name, actionType, script: _source.system.script, raisesFallen },
    ...(actionType === "boost" && boostItem && { boosted: item.type }),
  });
  const parts = [boostItem, item].filter((one) => one?.system.hasScripts).map(partOf);
  // Whoever deleted its card after the roll takes away what it would still have done.
  const gone = !boostItem && boost?.scripted ? boost.name : null;
  const onCard = boostItem && {
    ...{ item: boostItem.uuid, name: boostItem.name },
    ...(boostItem.system.hasScripts && boostItem.system.script.after.length > 0 && { scripted: true }),
  };
  if (!parts.length && !gone) return { scripts: null, fighters: [], boost: onCard };

  const fights = fightsOf(unit);
  const combatants = fights.flatMap((fight) => Array.from(fight.combatants));
  const fighters = distinctUnits(combatants.map(unitOfCombatant)).filter(({ role }) => role !== "goal");
  const [round] = fights.map(({ system: { round: now } }) => now);
  const turn = fights.map((fight) => fight.turnOf()).find(Boolean);
  const scripts = scriptsOf({ parts, gone, roll, fighters: fighters.map(describe), round, turn, answers });
  return { scripts, fighters, boost: onCard };
}

/** @param {Unit} unit  @param {Omit<ArmedBoost, "unit"|"round">} boost  @returns {Changes} */
const arm = (unit, boost) =>
  fightsOf(unit).map((fight) => {
    const { boosts, round } = fight.system;
    return { document: fight, update: { "system.boosts": [...boosts, { ...boost, unit: unit.id, round }] } };
  });

/**
 * What an action, or its commit, means for boosts. One that was used is armed. Of any other card, the boost it was used with
 * is spent, and those that its scripts took from others are lost; what was paid for them stays paid.
 * @param {{ changes: import("./ledger.mjs").BeingChange[], system: object }} result  Of the action.
 * @param {ArmedBoost|null} [used]
 * @param {{ unit: Unit, item: Item, id: string }} [played]  With the id of the request, when a card was used.
 * @returns {Changes}
 */
export function boostsAfter({ changes, system }, used = null, { unit, item, id } = {}) {
  if (item?.type === "boost") return arm(unit, { id, item: item.uuid, charge: system.charge });
  const robbed = new Set(changes.filter(({ disarmed }) => disarmed).map((change) => change.id));
  return takeOut((boost) => (boost.id === used?.id ? "committed" : robbed.has(boost.unit) ? "cancelled" : null));
}

/* -------------------------------------------- */
/*  Without one                                 */
/* -------------------------------------------- */

/**
 * As though the boost had never been used: its charge comes back (Q6), and its use, when the GM has limited them.
 * @param {ArmedBoost|null} boost
 * @param {{ fight: Combat, uses: import("../rules/use-limits.mjs").CardUse[] }} [cancelled]  Of a cancelled turn, the uses
 *   that are left without it.
 * @returns {Changes}
 */
export function giveBack(boost, cancelled) {
  const changes = boost ? [...takeOut(({ id }) => (id === boost.id ? "cancelled" : null)), ...refund(boost)] : [];
  for (const fight of everyFight()) {
    const { boosts, uses } = fight.system;
    const here = boosts.find(({ id }) => id === boost?.id);
    const kept = fight === cancelled?.fight ? cancelled.uses : uses;
    const left = here ? withoutUse(kept, { item: here.item, round: here.round, turn: here.unit }) : kept;
    if (left.length < uses.length) changes.push({ document: fight, update: { "system.uses": left } });
  }
  return changes;
}

/**
 * What is armed in a fight that is about to be deleted ends with it. Who goes on in another one keeps its pools, and gets
 * the charge back unless the boost is armed there too.
 * @param {Combat} fight
 * @returns {Changes}
 */
export function endBoosts(fight) {
  const others = everyFight().filter((one) => one !== fight);
  const isArmedThere = ({ id }) => others.some(({ system }) => system.boosts.some((one) => one.id === id));
  return fight.system.boosts
    .filter((boost) => !isArmedThere(boost))
    .flatMap((boost) => {
      const goesOn = fightsOf({ id: boost.unit }).some((one) => one !== fight);
      return [...endCard(boost.id, "cancelled"), ...(goesOn ? refund(boost) : [])];
    });
}

/** @param {unknown} id  @returns {ArmedBoost|null} */
export const findArmed = (id) =>
  everyFight()
    .flatMap(({ system }) => system.boosts)
    .find((boost) => boost.id === id) ?? null;
