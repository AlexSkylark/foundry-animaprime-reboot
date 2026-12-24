/**
 * What follows from a card or a step of the fight before it is written: the cards that fire by themselves. All of it goes into
 * the same write, so what happened and what it set off are there together or not at all, and nothing is fired twice.
 *
 * A part of its own of the GM's client, loaded while somebody in a fight has a card that fires: `loadAftermath` in
 * use-action.mjs.
 *
 * @typedef {import("./ledger.mjs").BeingChange} BeingChange
 * @typedef {import("../documents/units.mjs").Unit} Unit
 * @typedef {import("../rules/use-limits.mjs").CardUse} CardUse
 *
 * @typedef {object} Now         A running fight at this moment.
 * @property {Combat} fight
 * @property {number} round
 * @property {string} turn       What tells this turn from the others in the round, for use limits.
 * @property {{ unit: string, mark: string }|null} acting  `turnOf` the fight.
 * @property {string[]} joined   Who waits for the next round.
 * @property {CardUse[]} uses
 *
 * @typedef {object} Told        Who is told of the cards that fire.
 * @property {string|null} user  Id of who asked for what set them off.
 * @property {string[]} whisper  As on the card that did.
 * @property {boolean} blind
 * @property {typeof rollDice} [roll]  Their dice, when they may have to come again (turn-log.mjs).
 *
 * @typedef {object} Aftermath
 * @property {BeingChange[]} changes  All of them, at most one for each being.
 * @property {Unit[]} units           Those the changes are about, and more.
 * @property {object[]} cards         Data of chat messages to create, in order, each with an id and a time.
 * @property {import("./action-checks.mjs").Notice[]} forGM
 */
import { readStrike } from "../data/roll-record.mjs";
import { distinctUnits, fightsOf, unitOfCard, unitOfCombatant } from "../documents/units.mjs";
import { woundsBetween } from "../rules/chain.mjs";
import { isUsedUp } from "../rules/use-limits.mjs";
import { describeBeing, describeCard } from "./beings.mjs";
import { fireCards, stateOf } from "./fired-cards.mjs";
import { isTrusted } from "./gm-only.mjs";
import { openLedger } from "./ledger.mjs";
import { rollDice, speakerOf } from "./use-action.mjs";

/** The turn of a card that fires while nobody has one, as in fight.mjs. No unit has such an id. */
const NO_TURN = "none";

/**
 * After a card that was rolled, opened or committed.
 * @param {{ type: string, system: object, changes: BeingChange[] }} result  `type` of its message.
 * @param {Unit[]} units  All those of the action.
 * @param {(result: object) => { document: Document, update: object }[]} alongside  What is written with a result besides
 *   units: uses of cards, and boosts.
 * @param {Told & { cause: string|null }} context  `cause` is the id of the acting unit, if it is still there.
 * @returns {Aftermath & { alongside: object[] }}
 */
export function afterCard(result, units, alongside, { cause, ...context }) {
  const { type, system, changes } = result;
  const counted = alongside(result);
  const now = [...new Set(units.flatMap(fightsOf))].map((fight) => {
    const { round, turn, uses } = fight.system;
    const acting = fight.turnOf();
    const own = counted.find(({ document, update }) => document === fight && "system.uses" in update);
    return {
      ...{ fight, round, turn: acting?.unit ?? NO_TURN, acting, joined: turn.joined },
      uses: own?.update["system.uses"] ?? uses,
    };
  });
  const isStrike = type === "strike" && system.state === "committed";
  const happened = (before, after) => [
    ...(isStrike ? hits(system.targets, before, after, cause) : []),
    ...woundsBetween(before, after, cause),
  ];
  const { uses, ...rest } = follow(now, units, changes, happened, context);
  // Asked again, for a card that fired may have taken a boost from somebody.
  const others = alongside({ ...result, changes: rest.changes }).filter(
    ({ document, update }) => !("system.uses" in update && uses.some((one) => one.document === document)),
  );
  return { ...rest, alongside: [...others, ...uses] };
}

/**
 * Being struck, for each target of a strike, a miss included. One that took nothing because it is gone, knocked out or no
 * fighter has no card that fires at this.
 */
function hits(records, before, after, cause) {
  return records.flatMap((record) => {
    const id = unitOfCard(record)?.id;
    const place = after.findIndex((state) => state.id === id);
    if (place < 0) return [];
    // What the script of the strike did to it besides is no wound of the strike, but there is no telling them apart.
    const taken = after[place].wounds - before[place].wounds;
    return { id: "struck", unit: id, side: after[place].side, cause, wounds: readStrike(record).hit ? taken : 0 };
  });
}

/**
 * After a step of a fight.
 * @param {Now} now
 * @param {"turnStart"|"roundEnd"} id
 * @param {Unit|null} unit   Whose turn starts.
 * @param {BeingChange[]} changes  What the step did to that unit.
 * @param {{ user: string, roll?: typeof rollDice }} context  `user` is the id of who asked for it.
 * @param {Unit[]} [units]   All those the changes are about.
 * @returns {Aftermath & { uses?: CardUse[] }}  `uses` are those of the fight, when there are more.
 */
export function afterStep(now, id, unit, changes, context, units = unit ? [unit] : []) {
  const event = { id, unit: unit?.id ?? null, side: unit?.side, cause: null, wounds: 0 };
  const { uses, ...rest } = follow([now], units, changes, () => [event], {
    ...{ ...context, whisper: [], blind: false },
  });
  return { ...rest, uses: uses[0]?.update["system.uses"] };
}

/**
 * @param {Now[]} now  The fights this happens in. Their `uses` are changed.
 * @param {(before: object[], after: object[]) => import("../rules/chain.mjs").Event[]} happened
 * @param {Told} context
 * @returns {Aftermath & { uses: { document: Combat, update: object }[] }}
 */
function follow(now, units, changes, happened, context) {
  const fighting = distinctUnits(now.flatMap(({ fight }) => Array.from(fight.combatants, unitOfCombatant))).filter(
    ({ id, role }) => role !== "goal" && now.some(({ fight }) => fight.system.members.includes(id)),
  );
  const passives = fighting.flatMap((unit) => passivesOf(unit, now));
  if (!passives.length) return { changes, units, uses: [], cards: [], forGM: [] };

  const all = distinctUnits([...units, ...fighting]);
  const ledger = openLedger(all.map(describeBeing));
  const fighters = fighting.map(({ id }) => ledger.entry(id).being);
  const states = () => fighters.map(({ id }) => stateOf(ledger.entry(id)));
  const before = states();
  redo(ledger, changes);
  const counted = now.map(({ uses }) => uses);
  const events = happened(before, states());
  const [{ round }] = now;
  const acting = now.map((one) => one.acting).find(Boolean);
  const { roll = rollDice } = context;
  const { fired, forGM } = fireCards({ ledger, events, passives, fighters, round, now: acting, roll });
  return {
    changes: ledger.changes(),
    units: all,
    uses: now.flatMap(({ fight, uses }, i) =>
      uses === counted[i] ? [] : [{ document: fight, update: { "system.uses": uses } }],
    ),
    cards: fired.map(({ owner, system }) =>
      messageOf(
        all.find(({ id }) => id === owner),
        system,
        context,
      ),
    ),
    forGM,
  };
}

/** Brings a new ledger to where these changes lead. @param {BeingChange[]} changes */
function redo(ledger, changes) {
  for (const { id, pools, ended, given = [], ...marks } of changes) {
    const entry = ledger.entry(id);
    Object.assign(entry.pools, pools);
    for (const condition of ended) delete entry.held[condition];
    for (const { id: condition, strength, lasts = null } of given) {
      entry.held[condition] = strength ?? true;
      entry.renewed = { ...entry.renewed, [condition]: lasts };
    }
    Object.assign(entry, marks);
  }
}

/** The cards of a unit that fire. Who has joined in this round uses none before the next one (Q51). */
function passivesOf(unit, now) {
  const own = now.filter(({ fight }) => fight.system.members.includes(unit.id));
  if (own.some(({ joined }) => joined.includes(unit.id))) return [];
  // eslint-disable-next-line no-restricted-syntax -- asks in the same breath
  const cards = unit.actor.items.filter((item) => item.system.fires && isTrusted(item)).sort((a, b) => a.sort - b.sort);
  return cards.map((item) => {
    // eslint-disable-next-line no-restricted-syntax -- those in doubt are left out above
    const { fires, useLimit } = item.system;
    const useIn = ({ round, turn }) => ({ item: item.uuid, round, turn });
    return {
      // eslint-disable-next-line no-restricted-syntax -- as above
      ...{ owner: unit.id, fires, card: describeCard(item, {}), script: item._source.system.script },
      isUsedUp: () => own.some((one) => isUsedUp(useLimit, one.uses, useIn(one))),
      use() {
        if (useLimit.times !== null) for (const one of own) one.uses = [...one.uses, useIn(one)];
      },
    };
  });
}

/** Seen by who sees the card that set it off. Nobody asked for it, so it does not tell of a unit that players do not see. */
function messageOf(unit, system, { user, whisper, blind }) {
  const { isHidden } = describeBeing(unit);
  return {
    ...{ _id: foundry.utils.randomID(), type: "action", author: game.user.id, speaker: speakerOf(unit), blind },
    whisper: isHidden ? game.users.filter(({ isGM }) => isGM).map(({ id }) => id) : whisper,
    system: { ...system, user },
  };
}
