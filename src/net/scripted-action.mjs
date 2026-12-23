/**
 * What a card's script does in an action (rules-spec §4, steps 2 and 6). Loaded on demand with the interpreter, and only by
 * the GM's client: whoever plays cards without scripts needs none of it. action-logic.mjs asks it at each point.
 *
 * Pure, but for the dice of scripts, which are rolled by a function it is given. What the GM's client needs for armed boosts
 * comes with it, from boosts.mjs, which is not.
 *
 * @typedef {import("./action-checks.mjs").Being} Being
 * @typedef {import("./action-checks.mjs").Notice} Notice
 * @typedef {import("./action-logic.mjs").Refused} Refused
 *
 * @typedef {object} Part         One script that takes part in an action.
 * @property {string} name        Of the card.
 * @property {unknown} script     As it is stored.
 * @property {string} actionType  Type of the card.
 * @property {boolean} [raisesFallen]  Of the card.
 * @property {string} [boosted]   Of an armed boost: the type of the card it is used with.
 * @property {string} [fires]     What set it off, of a card that fires by itself (fired-cards.mjs).
 *
 * @typedef {Record<typeof GIVEN[number], number[]>} Given  What scripts give the roll, a number for each target; a maneuver
 *   has one.
 *
 * @typedef {object} Told         What scripts did besides changing units.
 * @property {Given|null} given
 * @property {{ text: string, target: number|null }[]} notes  `target` is a place among the targets.
 * @property {{ sides: number, faces: number[] }[]} scriptDice
 * @property {Notice} [refused]   A script stopped, and did nothing at all. With `scriptDice` the card goes on all the same:
 *   refused after a die, it could be tried until the die is good.
 * @property {string} [leftOut]   Its name.
 * @property {Notice[]} forGM
 *
 * @typedef {ReturnType<typeof scriptsOf>} Scripts
 */
import {
  GIVEN,
  LONGEST_NOTES,
  MOST_NOTES,
  MOST_SCRIPT_ROLLS,
  readAchievement,
  readManeuver,
  readStrike,
} from "../data/roll-record.mjs";
import { CONDITIONS, chargeCost } from "../rules/conditions.mjs";
import { lastingOf } from "../rules/durations.mjs";
import { runScript } from "../scripting/interpret.mjs";
import { emptyScript } from "../scripting/registry.mjs";
import { refusal } from "./action-checks.mjs";
import {
  ACTION,
  PREPARE,
  SKIPPED,
  diceOf,
  finishRoll,
  leftOut,
  named,
  openFor,
  played,
  reasonToSkip,
  struckBy,
} from "./action-logic.mjs";
import { partsOf } from "./boosts.mjs";
import { POOL_PATHS } from "./pools.mjs";

export { boostsAfter } from "./boosts.mjs";

/**
 * All that an action needs of its scripts and those of its boost.
 * @param {Omit<Parameters<typeof partsOf>[0], "scriptsOf">} action
 */
export const gatherScripts = (action) => partsOf({ ...action, scriptsOf });

/**
 * What the scripts of an action do at each point.
 * @param {object} what
 * @param {Part[]} what.parts     In the order they run in: the armed boost's first, then the action's.
 * @param {string|null} [what.gone]  The name of a boost whose card was deleted after the roll, though it had more to do.
 * @param {(dice: number, sides: number) => number[]} what.roll
 * @param {Being[]} what.fighters  Everybody in the fight, no goals.
 * @param {number} [what.round]
 * @param {{ unit: string, mark: string }|null} [what.turn]  `turnOf` the fight.
 */
export function scriptsOf({ parts, gone = null, roll, fighters, round, turn }) {
  const run = (ledger, slot, action, some = parts) =>
    runSlot(ledger, { parts: some, roll, fighters, round, turn }, slot, action);
  // Without a roll there is nothing to choose between the two. Only a boost has something to do before one that is none.
  const isRolled = Object.hasOwn(PREPARE, parts[0]?.boosted ?? parts[0]?.actionType);
  const slotsFor = { requirements: ["requirements"], ...(isRolled ? AROUND_ROLL : AT_ONCE) };
  return {
    fighters,

    /** Whether any script has something to do at this point. A boost that is only being armed has not. */
    has: (point) =>
      parts.some(
        ({ actionType, boosted, script }) =>
          (actionType !== "boost" || boosted) && slotsFor[point].some((slot) => script[slot].length > 0),
      ),

    /**
     * They see the units as they are before anything is paid. A boost was asked when it was armed, and is not asked again;
     * only whether it needs a target can be told no sooner than here.
     * @returns {Refused|null}
     */
    checkRequirements(action) {
      const asked = parts
        .map((part) => (part.boosted ? { ...part, script: { ...part.script, requirements: [] } } : part))
        .sort((one, other) => Boolean(one.boosted) - Boolean(other.boosted));
      const aim = { self: action.owner, targets: action.targets };
      const { refused, forGM } = run(openFor(action), "requirements", aim, asked);
      return refused ? { refused, forGM } : null;
    },

    runBefore: (ledger, self, targets) => run(ledger, "before", { self, targets }),

    /**
     * After the roll, for those who took its outcome, on everything as the outcome has left it.
     * @param {(Being|null)[]} aimed  All the card is aimed at, in its order.
     * @returns {{ system: object, refused?: Notice, leftOut?: string, forGM: Notice[] }}  Of the card, the fields that
     *   change. `leftOut` is the name of the card whose script stopped.
     */
    runAfter(ledger, type, system, owner, aimed) {
      const outcomes = OUTCOMES[type](system);
      const places = aimed.flatMap((being, i) => (reasonToSkip(system, being) ? [] : [i]));
      const action = {
        self: owner,
        targets: places.map((i) => aimed[i]),
        rolls: type === "maneuver" ? outcomes : places.map((i) => outcomes[i]),
      };
      const runs = slotsFor.after.map((slot) => run(ledger, slot, action));
      if (gone) runs.unshift(withoutCard(gone));
      const all = (list) => runs.flatMap((told) => told[list]);
      const onCard = all("notes").map(({ text, target }) => ({
        text,
        target: target === null ? null : places[target],
      }));
      const kept = addToCard(system, { notes: onCard, scriptDice: all("scriptDice") });
      const { refused, leftOut } = runs.find((told) => told.refused) ?? {};
      return { system: kept.system, refused, leftOut, forGM: [...all("forGM"), ...kept.forGM] };
    },
  };
}

/** What runs at each point of an action. */
const AROUND_ROLL = { before: ["before"], after: ["after"] };
const AT_ONCE = { before: [], after: ["before", "after"] };

/** What the outcomes of a roll were, one for each target; a maneuver has one. */
const OUTCOMES = {
  strike: ({ targets }) => targets.map(readStrike),
  achievement: ({ target }) => [readAchievement(target)],
  maneuver: (system) => [readManeuver(system)],
  action: () => [],
};

/* -------------------------------------------- */
/*  Running a script                            */
/* -------------------------------------------- */

/** The note on a card of which something needed a target and found none. */
const NO_TARGET = "ANIMAPRIME.Card.NoTarget";

const POOL_AT = Object.fromEntries(Object.entries(POOL_PATHS).map(([pool, path]) => [`system.${path}`, pool]));

/**
 * A being as scripts take it. Of its statuses only the rules' own conditions: a wound ends all the interpreter knows of, and
 * Foundry's defeat mark is none of them.
 * @param {import("./ledger.mjs").Entry} entry
 * @returns {import("../scripting/interpret.mjs").Unit}
 */
function unitOf({ being, pools, held, renewed, raised }) {
  const { id, type, side, isFallen, defense, difficulty, maxFocus, maxWounds } = being;
  const system = { defense, difficulty, actionDiceMax: maxFocus, health: { max: maxWounds }, counter: {} };
  for (const [pool, value] of Object.entries(pools)) {
    const [key, inner] = POOL_PATHS[pool].split(".");
    if (inner) system[key][inner] = value;
    else system[key] = value;
  }
  const conditions = CONDITIONS.map((condition) => condition.id).filter((condition) => held[condition]);
  const lasting = { ...lastingOf(being.sources ?? []), ...renewed };
  return { id, type, side, system, conditions, strengths: held, lasting, isFallen: Boolean(isFallen) && !raised };
}

/** Takes over what a script did. @param {import("../scripting/interpret.mjs").RunResult} result */
function apply(ledger, { changes, conditions, raised, disarmed }) {
  for (const { unit, path, value } of changes) ledger.entry(unit).pools[POOL_AT[path]] = value;
  for (const { unit, condition, active, strength, lasts = null } of conditions) {
    const entry = ledger.entry(unit);
    if (!active) {
      delete entry.held[condition];
      continue;
    }
    entry.held[condition] = strength ?? true;
    const { [condition]: before = null } = { ...lastingOf(entry.being.sources ?? []), ...entry.renewed };
    if (lasts !== before) entry.renewed = { ...entry.renewed, [condition]: lasts };
  }
  for (const id of raised) ledger.entry(id).raised = true;
  for (const id of disarmed) ledger.entry(id).disarmed = true;
}

/**
 * Those of these units that a unit's cards reach and count (Q56). What a player's card did to hidden ones, or how much it
 * did because of them, would tell that they are there. A unit always finds itself.
 * @param {Being} self
 * @param {Being[]} beings
 */
export const withinReach = (self, beings) =>
  self.isPlayers ? beings.filter(({ id, isHidden }) => !isHidden || id === self.id) : beings;

/**
 * Runs one slot of every part. One that stops does nothing, and the others go on; whoever asks decides what it means.
 * @param {{ parts: Part[], roll: Function, fighters: Being[], round?: number, turn?: object|null,
 *   event?: import("../rules/chain.mjs").Event }} what  `event` is what set the card off.
 * @param {{ self: Being, targets: Being[], rolls?: object[] }} action  `rolls` as the interpreter wants them.
 * @returns {Told}
 */
export function runSlot(ledger, { parts, roll, fighters, round, turn, event }, slot, { self, targets, rolls }) {
  const told = { given: null, notes: [], scriptDice: [], forGM: [] };
  const units = (beings) => beings.map(({ id }) => unitOf(ledger.entry(id)));
  const cause = event?.cause ? withinReach(self, [ledger.entry(event.cause)?.being].filter(Boolean)) : [];
  for (const { name, script, actionType, raisesFallen, boosted, fires = "" } of parts) {
    const faces = [];
    const dice = [];
    const [causing = null] = units(cause);
    const context = {
      ...{ actionType, boosted, raisesFallen, round, turn, rolls, faces },
      ...{ self: units([self])[0], targets: units(targets), units: units(withinReach(self, fighters)) },
      ...{ fires, cause: causing, eventWounds: event?.wounds },
    };
    let result;
    while ((result = runScript(script, slot, context)).status === "needsRoll") {
      const { index, dice: count, sides } = result.roll;
      faces[index] = roll(count, sides);
      dice.push({ sides, faces: faces[index] });
    }
    if (result.status !== "done") {
      if (!told.refused) Object.assign(told, { refused: refusalOf(name, result), leftOut: name });
      // The GM is told of what is wrong with a script, and of one that did not do its part after the roll.
      if (result.status === "failed" || slot === "after") told.forGM.push(stoppedNotice(name, result));
      // Whatever dice it rolled are on the card, and that is all it did.
      result = runScript(emptyScript(), slot, context);
    }
    apply(ledger, result);
    told.given = addUp(told.given, result);
    if (result.lacksTarget) told.notes.push({ text: NO_TARGET, target: null });
    told.notes.push(...result.notes);
    told.scriptDice.push(...dice);
    for (const id of new Set(result.skipped.map(({ unit }) => unit)))
      told.forGM.push({ key: `${ACTION}ScriptSkipped`, data: { name, unit: ledger.entry(id).being.name } });
  }
  return told;
}

/** Of two parts everything adds up, except for the factor of the ability dice, of which the larger counts (Q31). */
function addUp(given, result) {
  const amounts = GIVEN.map((id) => {
    const add = id === "abilityFactor" ? Math.max : (one, other) => one + other;
    return [id, given ? given[id].map((amount, i) => add(amount, result[id][i])) : result[id]];
  });
  return Object.fromEntries(amounts);
}

/** Of a broken script the player learns no more than that. What the GM wrote is shown as it is. */
function refusalOf(name, { status, message }) {
  if (status === "failed") return refusal("BrokenScript", { name });
  return message.startsWith("ANIMAPRIME.") ? { key: message } : refusal("ByScript", { text: message });
}

const stoppedNotice = (name, { message, path }) => ({
  key: `${ACTION}ScriptStopped`,
  data: { name, reason: message, path: path.join(" › ") },
});

/** What there is to tell of a boost whose card is gone. @returns {Told} */
function withoutCard(name) {
  const refused = refusal("CardGone");
  const forGM = [stoppedNotice(name, { message: refused.key, path: ["after"] })];
  return { given: null, notes: [], scriptDice: [], refused, leftOut: name, forGM };
}

/** Notes and dice of scripts added to those on the card, as many as it holds. */
export function addToCard({ notes = [], scriptDice = [] }, told) {
  const all = [...notes, ...told.notes].filter(
    ({ text }, i, list) => text !== NO_TARGET || list.findIndex((note) => note.text === NO_TARGET) === i,
  );
  let length = 0;
  const kept = all.filter(({ text }, i) => i < MOST_NOTES && (length += text.length) <= LONGEST_NOTES);
  return {
    system: { notes: kept, scriptDice: [...scriptDice, ...told.scriptDice].slice(0, MOST_SCRIPT_ROLLS) },
    forGM: kept.length < all.length ? [{ key: `${ACTION}NotesCut`, data: { count: all.length - kept.length } }] : [],
  };
}

/* -------------------------------------------- */
/*  A card that does something before its roll  */
/* -------------------------------------------- */

/**
 * Pays the charge of a card and runs what its script does before the roll. The card then waits for the player's choice.
 * @param {import("./action-logic.mjs").Action} action  One that `checkUse` let pass and `mustOpen` is true for.
 * @returns {import("./action-logic.mjs").Result|Refused}
 */
export function openCard(action) {
  const { card, owner, targets, scripts } = action;
  const charge = chargeCost(card.cost, owner.conditions);
  const ledger = openFor(action);
  ledger.change(owner, { chargeDice: owner.pools.chargeDice - charge });
  const told = scripts.runBefore(ledger, owner, targets);
  if (told.refused && !told.scriptDice.length) return told;
  const kept = addToCard({}, told);
  return {
    type: card.type,
    system: {
      ...{ state: "choosing", ...played(card.type, action, charge) },
      ...{ aimed: targets.map(named), given: told.given, ...kept.system },
    },
    changes: ledger.changes(),
    notices: told.refused ? [leftOut({ name: told.leftOut })] : [],
    forGM: [...told.forGM, ...kept.forGM],
  };
}

/**
 * Rolls a card that `openCard` made, with the choices of its player. Its charge is paid. Who is gone by now is left out;
 * with nobody left it is cancelled and its charge comes back (Q58). Who was knocked out, and a goal that was completed, stay
 * on the card, and settling it says that they took nothing.
 * @param {import("./action-logic.mjs").Waiting} waiting  `targets` are all it is aimed at.
 * @param {{ card: import("./action-checks.mjs").Card, choices: { style?: string, targets: unknown[] } }} chosen  The choices
 *   in the order of `aimed` on the card.
 * @returns {Refused | { roll: import("./action-logic.mjs").Roll }}
 */
export function prepareChosen({ type, system, owner, targets: aimed, scripts }, { card, choices }) {
  if (!owner) return { refused: refusal("OwnerGone") };
  if (!card.roll) return { refused: refusal("BadRoll", { name: card.name }) };
  const places = aimed.flatMap((being, i) => (being ? [i] : []));
  const targets = places.map((i) => aimed[i]);
  const gone = system.aimed.filter((_named, i) => !aimed[i]).map(({ name }) => SKIPPED.gone(name));
  const isManeuver = type === "maneuver";
  if (!targets.length && !isManeuver) {
    const finish = () => {
      const ledger = openFor({ owner, targets: [], scripts: null });
      if (system.charge) ledger.change(owner, { chargeDice: owner.pools.chargeDice + system.charge });
      return { system: { state: "cancelled" }, changes: ledger.changes(), notices: gone };
    };
    return { roll: { dice: [], cut: 0, finish } };
  }

  const left = ([id, amounts]) => [id, isManeuver ? amounts : places.map((i) => amounts[i])];
  const given = Object.fromEntries(Object.entries(system.given).map(left));
  const chosen = { style: choices.style, targets: places.map((i) => choices.targets[i]) };
  const prepared = PREPARE[type](card, owner, targets, chosen, given);
  if (prepared.refused) return prepared;
  const { pools, pay, record } = prepared;
  return {
    roll: {
      ...diceOf(pools),
      finish(faces) {
        const ledger = openFor({ owner, targets, scripts });
        pay(ledger);
        const placeOf = (target) => (places.includes(target) ? places.indexOf(target) : null);
        const update = {
          ...{ state: "pending", given: null, ...record(faces) },
          // A note about somebody who is gone stays, but about nobody.
          notes: system.notes.map(({ text, target }) => ({ text, target: placeOf(target) })),
          aimed: isManeuver ? places.map((i) => system.aimed[i]) : [],
        };
        const aim = { targets: struckBy(type, update, targets), aimed: targets, scripts };
        const result = finishRoll(ledger, type, system, update, owner, aim);
        return { ...result, notices: [...gone, ...result.notices] };
      },
    },
  };
}
