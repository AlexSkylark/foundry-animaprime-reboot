/**
 * Cards that fire by themselves (rules-spec §7), one after another and with those they set off in turn, on the numbers of an
 * action or step that is worked out but not written yet. Loaded with aftermath.mjs, which finds the cards and writes.
 *
 * Pure, but for the dice of scripts, which are rolled by a function it is given.
 *
 * @typedef {object} Passive     A card that fires, of a unit in the fight.
 * @property {string} owner      Id of the unit.
 * @property {string} fires      One of `TRIGGER_IDS`.
 * @property {import("./action-checks.mjs").Card} card
 * @property {unknown} script
 * @property {() => boolean} isUsedUp  Whether its use limit is reached, uses in this very chain included.
 * @property {() => void} use    Counts a use.
 *
 * @typedef {object} Fired
 * @property {string} owner
 * @property {object} system     Of the card in the chat.
 */
import { chargeCost } from "../rules/conditions.mjs";
import { hasAllWounds } from "../rules/fallen.mjs";
import { MOST_CHAINED, isSetOff, woundsBetween } from "../rules/chain.mjs";
import { ACTION, named, played } from "./action-logic.mjs";
import { addToCard, runSlot, withinReach } from "./scripted-action.mjs";

const NO_CAUSE = "ANIMAPRIME.Script.Result.noCause";

/** @param {import("./ledger.mjs").Entry} entry  @returns {import("../rules/chain.mjs").State} */
export function stateOf({ being: { id, side, isFallen, maxWounds }, pools: { wounds }, raised }) {
  return { id, side, wounds, isFallen: (Boolean(isFallen) && !raised) || hasAllWounds({ wounds, maxWounds }) };
}

/**
 * @param {object} what
 * @param {ReturnType<typeof import("./ledger.mjs").openLedger>} what.ledger  With all fighters in it. Changed in place.
 * @param {import("../rules/chain.mjs").Event[]} what.events  What has happened, in order.
 * @param {Passive[]} what.passives  In the order in which they fire at one event.
 * @param {import("./action-checks.mjs").Being[]} what.fighters
 * @param {number} what.round
 * @param {{ unit: string, mark: string }|null} [what.now]  Whose turn it is, for durations.
 * @param {(dice: number, sides: number) => number[]} what.roll
 * @returns {{ fired: Fired[], forGM: import("./action-checks.mjs").Notice[] }}
 */
export function fireCards({ ledger, events, passives, fighters, round, now, roll }) {
  const [fired, forGM] = [[], []];
  const states = () => fighters.map(({ id }) => stateOf(ledger.entry(id)));
  const left = events.map((event) => ({ event, isChained: false }));
  let chained = 0;
  // It grows as cards set off others.
  for (const { event, isChained } of left) {
    for (const passive of passives) {
      const owner = ledger.entry(passive.owner);
      if (!isSetOff(passive.fires, event, stateOf(owner)) || passive.isUsedUp()) continue;
      if (event.unit && !withinReach(owner.being, [ledger.entry(event.unit).being]).length) continue;
      if (isChained && chained === MOST_CHAINED) {
        forGM.push({ key: `${ACTION}ChainCut`, data: { name: passive.card.name, count: MOST_CHAINED } });
        return { fired, forGM };
      }
      const before = states();
      const { system, forGM: told } = fire(passive, event, { ledger, fighters, round, turn: now, roll });
      forGM.push(...told);
      if (!system) continue;
      passive.use();
      if (isChained) chained += 1;
      fired.push({ owner: passive.owner, system });
      left.push(...woundsBetween(before, states(), passive.owner).map((next) => ({ event: next, isChained: true })));
    }
  }
  return { fired, forGM };
}

/**
 * One card. When its requirements are not met or its charge is not there, nothing happens and nobody is told: that is how it
 * waits for its moment. The GM is told of a script that does not work.
 * @returns {{ system?: object, forGM: import("./action-checks.mjs").Notice[] }}
 */
function fire({ owner: ownerId, fires, card, script }, event, { ledger, ...fight }) {
  const entry = ledger.entry(ownerId);
  const owner = entry.being;
  const { name, type: actionType, raisesFallen, cost } = card;
  const what = { ...fight, event, parts: [{ name, actionType, script, raisesFallen, fires }] };
  // Of something that happened to the unit itself, who did it; to an ally, that ally.
  const about = ledger.entry(event.unit === ownerId ? event.cause : event.unit)?.being;
  const targets = about ? withinReach(owner, [about]) : [];
  const run = (slot) => runSlot(ledger, what, slot, { self: owner, targets });

  const required = run("requirements");
  if (required.refused) return { forGM: required.forGM };
  const held = entry.pools.chargeDice;
  const charge = chargeCost(cost, entry.held);
  if (charge > held) return { forGM: [] };
  entry.pools.chargeDice = held - charge;
  const told = run("after");
  // After a die it goes on, as any card does.
  if (told.refused && !told.scriptDice.length) {
    entry.pools.chargeDice = held;
    // Who did it is out of its reach, or gone: nothing is wrong with the script.
    return { forGM: told.refused.key === NO_CAUSE ? [] : told.forGM };
  }
  const kept = addToCard({}, told);
  return {
    system: {
      ...{ state: "committed", ...played("action", { card, owner, targets }, charge) },
      ...{ actionType, fired: fires, targets: targets.map(named), ...kept.system },
    },
    forGM: [...told.forGM, ...kept.forGM],
  };
}
