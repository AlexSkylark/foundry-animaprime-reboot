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
 * @param {Combat[]} [fights]
 * @returns {Changes}
 */
function takeOut(fateOf, fights = everyFight()) {
  const ended = new Map();
  const changes = [];
  for (const fight of fights) {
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
  /* eslint-disable no-restricted-syntax -- whoever calls this has asked `requireTrustedCards` for both cards */
  const partOf = ({ uuid: id, name, type: actionType, _source, system: { raisesFallen } }) => ({
    ...{ id, name, actionType, script: _source.system.script, raisesFallen },
    ...(actionType === "boost" && boostItem && { boosted: item.type }),
  });
  const parts = [boostItem, item].filter((one) => one?.system.hasScripts).map(partOf);
  // Whoever deleted its card after the roll takes away what it would still have done.
  const gone = !boostItem && boost?.scripted ? boost.name : null;
  const onCard = boostItem && {
    ...{ item: boostItem.uuid, name: boostItem.name },
    ...(boostItem.system.hasScripts && boostItem.system.script.after.length > 0 && { scripted: true }),
  };
  /* eslint-enable no-restricted-syntax */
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
 * @param {{ changes: import("./ledger.mjs").BeingChange[], system: object, given?: ArmedBoost[] }} result  Of the action.
 *   `given` are boosts that go back in the same write, see `giveAllBack`.
 * @param {ArmedBoost|null} [used]
 * @param {{ unit: Unit, item: Item, id: string }} [played]  With the id of the request, when a card was used.
 * @returns {Changes}
 */
export function boostsAfter({ changes, system, given = [] }, used = null, { unit, item, id } = {}) {
  if (item?.type === "boost") return arm(unit, { id, item: item.uuid, charge: system.charge });
  const robbed = new Set(changes.filter(({ disarmed }) => disarmed).map((change) => change.id));
  const isGone = ({ id: one, unit: owner }) => robbed.has(owner) || given.some((boost) => boost.id === one);
  return takeOut((boost) => (boost.id === used?.id ? "committed" : isGone(boost) ? "cancelled" : null));
}

/* -------------------------------------------- */
/*  Without one                                 */
/* -------------------------------------------- */

/** The uses of a fight without those of these boosts, when the GM has limited them. The same list when there are none. */
const usesWithout = ({ system: { uses, boosts } }, given) =>
  boosts
    .filter((boost) => given.some(({ id }) => id === boost.id))
    .reduce((left, boost) => withoutUse(left, boost), uses);

/** Their uses come back. @returns {Changes} */
const forgetIn = (fights, given) =>
  fights
    .map((fight) => ({ document: fight, update: { "system.uses": usesWithout(fight, given) } }))
    .filter(({ document, update }) => update["system.uses"] !== document.system.uses);

/**
 * As though the boost had never been used: its charge comes back (Q6), and its use.
 * @param {ArmedBoost} boost
 * @returns {Changes}
 */
export const giveBack = (boost) => [
  ...takeOut(({ id }) => (id === boost.id ? "cancelled" : null)),
  ...refund(boost),
  ...forgetIn(everyFight(), [boost]),
];

/**
 * No boost is kept for another turn (Q62): what is armed in a fight as a turn in it ends is given back, in the other fights
 * too. The charge and the uses of this fight are not written yet, for what else the end brings goes on from them.
 * @param {Combat} fight
 * @returns {{ given: ArmedBoost[], units: Unit[], charges: { id: string, pools: object, ended: [] }[],
 *   uses: import("../rules/use-limits.mjs").CardUse[], changes: Changes }}  `given` is for `boostsAfter`, which takes them out.
 */
export function giveAllBack(fight) {
  const { boosts: given } = fight.system;
  const paid = given.map(({ unit, charge }) => ({ unit: charge ? unitById(unit) : null, charge }));
  const owners = paid.filter(({ unit }) => unit);
  return {
    given,
    units: owners.map(({ unit }) => unit),
    charges: owners.map(({ unit: { id, actor }, charge }) => ({
      ...{ id, pools: { chargeDice: actor._source.system.chargeDice + charge }, ended: [] },
    })),
    uses: usesWithout(fight, given),
    changes: forgetIn(
      everyFight().filter((one) => one !== fight),
      given,
    ),
  };
}

/** What is armed in this fight is not in the others any more, for it is given back here. @returns {Changes} */
export function disarmElsewhere(fight) {
  const { boosts: given } = fight.system;
  const others = everyFight().filter((one) => one !== fight);
  const isGiven = ({ id }) => given.some((boost) => boost.id === id);
  return [...takeOut((boost) => (isGiven(boost) ? "cancelled" : null), others), ...forgetIn(others, given)];
}

/**
 * The same for a fight that is about to be deleted. The pools of who does not go on in another one are emptied anyway.
 * @param {Combat} fight
 * @returns {Changes}
 */
export function endBoosts(fight) {
  const { boosts: given } = fight.system;
  return [
    ...disarmElsewhere(fight),
    ...given.flatMap(({ id }) => endCard(id, "cancelled")),
    ...given.filter(({ unit }) => fightsOf({ id: unit }).some((one) => one !== fight)).flatMap(refund),
  ];
}

/** @param {unknown} id  @returns {ArmedBoost|null} */
export const findArmed = (id) =>
  everyFight()
    .flatMap(({ system }) => system.boosts)
    .find((boost) => boost.id === id) ?? null;
