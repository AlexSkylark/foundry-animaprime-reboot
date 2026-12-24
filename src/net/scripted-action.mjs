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
 * @property {string} [id]        Of the card: a choice for one is none for another. Not needed where nobody can choose.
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
 * @property {Ask} [ask]          A script waits for a choice. Nothing of the action may be written then.
 * @property {Notice[]} forGM
 *
 * @typedef {import("../scripting/interpret.mjs").Choice & { name: string, about: Being|null }} Ask  `name` of the card whose
 *   script asks, `about` the unit it asks about. `askBack` makes a name of it, for who asked.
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
import { CONDITIONS } from "../rules/conditions.mjs";
import { lastingOf } from "../rules/durations.mjs";
import { runScript } from "../scripting/interpret.mjs";
import { holds } from "../scripting/questions.mjs";
import { BLOCKS, SLOTS, emptyScript, slotOf } from "../scripting/registry.mjs";
import { validateScript } from "../scripting/validate.mjs";
import { refusal } from "./action-checks.mjs";
import { ACTION, PREPARE, openFor, reasonToSkip } from "./action-logic.mjs";
import { boostsAfter, partsOf } from "./boosts.mjs";
import { turnsAfter } from "./given-turns.mjs";
import { POOL_PATHS } from "./pools.mjs";

export { askBack } from "./ask-back.mjs";

/**
 * What is written besides, with what an action did to units: boosts, the turns it took and the actions it gave.
 * @param {Parameters<typeof boostsAfter>} action
 */
export const boostsAndTurnsAfter = (...action) => [...boostsAfter(...action), ...turnsAfter(action[0].changes)];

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
 * @param {unknown} [what.answers]  Of the user, to what the scripts ask at this point of the action.
 */
export function scriptsOf({ parts, gone = null, roll, fighters, round, turn, answers }) {
  const talk = { answers: Array.isArray(answers) ? answers : [], used: 0 };
  const run = (ledger, slot, action, some = parts) =>
    runSlot(ledger, { parts: some, roll, fighters, round, turn, talk }, slot, action);
  // Without a roll there is nothing to choose between the two. Only a boost has something to do before one that is none.
  const isRolled = Object.hasOwn(PREPARE, parts[0]?.boosted ?? parts[0]?.actionType);
  /** What can run now. Of a boost that is only being armed that is nothing. */
  const active = parts.filter(({ actionType, boosted }) => actionType !== "boost" || boosted);
  const slotsFor = { requirements: ["requirements"], ...(isRolled ? AROUND_ROLL : AT_ONCE) };
  /**
   * Dice that fall in the same step before a choice would fall anew with the answer, and an answer that only fits good ones
   * could be given until they are. Of one part of one script validation sees to it.
   * @returns {Refused|null}
   */
  const lateChoice = () => {
    for (const slots of [slotsFor.before, slotsFor.after]) {
      let other = null;
      for (const slot of slots)
        for (const { name, script } of active) {
          if (other !== null && holds(script[slot], "asks"))
            return { refused: refusal("ChoiceAfterDice", { name, other }) };
          if (holds(script[slot], "rolls")) other ??= name;
        }
    }
    return null;
  };
  return {
    fighters,

    /** Whether any script has something to do at this point. A boost that is only being armed has not. */
    has: (point) => active.some(({ script }) => slotsFor[point].some((slot) => script[slot].length > 0)),

    /** Whether one may ask for something after the roll. Whether it will depends on what comes of the roll. */
    asksAfter: () => parts.some(({ script }) => !validateScript(script).length && holds(script.after, "asks")),

    /**
     * They see the units as they are before anything is paid. A boost was asked when it was armed, and is not asked again;
     * only whether it needs a target can be told no sooner than here, and whether the two go together.
     * @returns {Refused|null}
     */
    checkRequirements(action) {
      const asked = parts
        .map((part) => (part.boosted ? { ...part, script: { ...part.script, requirements: [] } } : part))
        .sort((one, other) => Boolean(one.boosted) - Boolean(other.boosted));
      const aim = { self: action.owner, targets: action.targets };
      const { refused, forGM } = run(openFor(action), "requirements", aim, asked);
      return refused ? { refused, forGM } : lateChoice();
    },

    /** @returns {Told & { system: object }}  `system` holds the fields of the card that tell of it. */
    runBefore(ledger, self, targets) {
      const told = run(ledger, "before", { self, targets });
      const { system, forGM } = addToCard({}, told);
      return { ...told, system, forGM: [...told.forGM, ...forGM] };
    },

    /**
     * After the roll, for those who took its outcome, on everything as the outcome has left it.
     * @param {(Being|null)[]} aimed  All the card is aimed at, in its order.
     * @returns {{ ask: Ask } | { system: object, refused?: Notice, leftOut?: string, forGM: Notice[] }}  Of the card, the
     *   fields that change. `leftOut` is the name of the card whose script stopped.
     */
    runAfter(ledger, type, system, owner, aimed) {
      const outcomes = OUTCOMES[type](system);
      const places = aimed.flatMap((being, i) => (reasonToSkip(system, being) ? [] : [i]));
      const action = {
        self: owner,
        targets: places.map((i) => aimed[i]),
        rolls: type === "maneuver" ? outcomes : places.map((i) => outcomes[i]),
      };
      const runs = [];
      for (const slot of slotsFor.after) {
        const told = run(ledger, slot, action);
        if (told.ask) return { ask: told.ask };
        runs.push(told);
      }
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
function apply(ledger, { changes, conditions, raised, disarmed, turns }) {
  for (const { unit, path, value } of changes) ledger.entry(unit).pools[POOL_AT[path]] = value;
  for (const { unit, condition, active, strength, lasts = null } of conditions) {
    const entry = ledger.entry(unit);
    if (!active) {
      delete entry.held[condition];
      continue;
    }
    entry.held[condition] = strength ?? true;
    const { [condition]: before = null } = { ...lastingOf(entry.being.sources ?? []), ...entry.renewed };
    // Another strength is another effect, which has to be told its time even if that is the old one.
    if (lasts !== before || entry.held[condition] !== entry.being.conditions[condition])
      entry.renewed = { ...entry.renewed, [condition]: lasts };
  }
  for (const id of raised) ledger.entry(id).raised = true;
  for (const id of disarmed) ledger.entry(id).disarmed = true;
  for (const { unit, ...given } of turns) {
    const entry = ledger.entry(unit);
    for (const [change, count] of Object.entries(entry.turns ?? {})) given[change] += count;
    entry.turns = given;
  }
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
 *   event?: import("../rules/chain.mjs").Event, talk?: { answers: unknown[], used: number } }} what  `event` is what set the
 *   card off. `talk` goes on from script to script; without it nothing can be asked.
 * @param {{ self: Being, targets: Being[], rolls?: object[] }} action  `rolls` as the interpreter wants them.
 * @returns {Told}
 */
export function runSlot(ledger, { parts, roll, fighters, round, turn, event, talk }, slot, { self, targets, rolls }) {
  const told = { given: null, notes: [], scriptDice: [], forGM: [] };
  const units = (beings) => beings.map(({ id }) => unitOf(ledger.entry(id)));
  const cause = event?.cause ? withinReach(self, [ledger.entry(event.cause)?.being].filter(Boolean)) : [];
  for (const { id: card, name, script, actionType, raisesFallen, boosted, fires = "" } of parts) {
    const faces = [];
    const dice = [];
    const [causing = null] = units(cause);
    const context = {
      ...{ actionType, boosted, raisesFallen, round, turn, rolls, faces },
      ...{ self: units([self])[0], targets: units(targets), units: units(withinReach(self, fighters)) },
      ...{ fires, cause: causing, eventWounds: event?.wounds },
      ...{ card, answers: talk?.answers.slice(talk.used) },
    };
    let result;
    while ((result = runScript(script, slot, context)).status === "needsRoll") {
      const { index, dice: count, sides } = result.roll;
      faces[index] = roll(count, sides);
      dice.push({ sides, faces: faces[index] });
    }
    if (result.status === "needsChoice") {
      const { choice } = result;
      const about = (choice.unit ? ledger.entry(choice.unit).being : targets[choice.target]) ?? null;
      return { ...told, ask: { ...choice, index: talk.used + choice.index, name, about } };
    }
    // Also of one that stops, or its answers would be taken for those to the next.
    if (talk) talk.used += result.asked;
    if (result.status !== "done") {
      if (!told.refused) Object.assign(told, { refused: refusalOf(name, result), leftOut: name });
      // The GM is told of what is wrong with a script, and of one that did not do its part after the roll.
      if (result.status === "failed" || slot === "after")
        told.forGM.push(stoppedNotice(name, result, script, actionType));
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

/** @returns {Notice} */
const stoppedNotice = (name, { message, path }, script, actionType) => ({
  key: `${ACTION}ScriptStopped`,
  data: { name, reason: { key: message }, path: placeOf(script, path, actionType) },
});

/** Where in a script something is, as the editor calls it: the part, and the blocks one inside the other. @returns {Notice} */
function placeOf(script, [slot, ...steps], actionType) {
  if (!Object.hasOwn(SLOTS, slot)) return { key: "ANIMAPRIME.Item.Tab.script" };
  let place = { key: slotOf(slot, script, { actionType }).label };
  let [inner, list] = [script?.[slot], slot];
  for (const step of steps) {
    inner = inner?.[step];
    // Tests and the cases of a block have a number too.
    if (typeof step === "number" && !["tests", "branches"].includes(list)) {
      const label = { key: BLOCKS[inner?.type]?.label ?? "ANIMAPRIME.ScriptEditor.Unknown" };
      place = { key: `${ACTION}ScriptPlace`, data: { place, number: step + 1, label } };
    }
    list = step;
  }
  return place;
}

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
