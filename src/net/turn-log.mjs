/**
 * What happened in the round in progress, so that a turn can be cancelled and the GM can go back to any of them (rules-spec
 * Q55 and Q70). GM's client only, loaded on demand with whatever writes to it. Undoing is in turn-undo.mjs.
 *
 * Every write of a card is looked at just before it goes out, whatever worked it out: what it changes on units, effects,
 * boosts, uses and other cards goes into `system.timeline` of the fight, in the same write. So does what the start and the
 * end of a turn do. An entry holds changes, not states: of a number the difference, of a list what came and went. So undoing
 * it leaves alone what somebody else did meanwhile.
 *
 * @typedef {{ document: Document, update: object }[]} Changes  As `applyChanges` takes them, like `others`.
 *
 * @typedef {object} Entry
 * @property {string} card   Id of the card in the chat, or of the request of a step. Its first entry is that of its use,
 *   others are of a reroll or commit.
 * @property {string} steps  JSON of a list of `Step`, so that no path in it is taken for one of the fight.
 * @property {boolean} [late]  Of a card from another turn, or from between two: cancelling the turn leaves it.
 * @property {string} [write]  The same for one use in all the fights it is in, if there are several.
 * @property {string} [mark]   With `turn`, for a step of the fight: `Mark` in rules/turn-record.mjs.
 *
 * @typedef {{ cards: string[] }                                         Chat cards that were made.
 *   | { at: string, path: string, by: number }                         A number. `at` is the uuid of the document.
 *   | { at: string, path: string, added: any[], removed: any[] }       A list.
 *   | { at: string, path: string, round: number, added: string[], removed: string[] }  Turns given or taken in a fight.
 *   | { at: string, path: string, old?: any, now?: any }               Anything else. `old` is missing when nothing was there,
 *                                                                      `now` when it is a part of a card in the chat.
 *   | { at: string, made: string[] }                                   Effects given to an actor.
 *   | { at: string, lost: object[] }                                   Effects taken from it, whole.
 *   | { drawn: Record<string, number> }} Step                          Dice of the card, when the entry is `late`.
 */
import { fightsOf } from "../documents/units.mjs";
import { draw, drawnBetween, rollsFor, withRolls } from "../rules/known-dice.mjs";
import { takesTurn } from "../rules/turn-actions.mjs";
import { nextNumber } from "../rules/turn-record.mjs";
import { useIn } from "./turn-gate.mjs";

const getProperty = (object, path) => foundry.utils.getProperty(object, path);
const json = JSON.stringify;
export const isSame = (a, b) => json(a) === json(b);
/** As it is stored, or will be. */
export const plain = (value) =>
  value instanceof Set ? [...value] : foundry.data.operators.DataFieldOperator.get(value);

/** Of a fight only these are the doing of a card. The rest of the turn order goes back by its own rules. */
const FIGHT_LISTS = ["system.uses", "system.actions", "system.boosts"];
export const TURN = "system.turn";
/** What cards give and take of it (given-turns.mjs), and whose start of a turn has been. */
export const TURN_LISTS = ["extra", "lost", "more", "started"];

/* -------------------------------------------- */
/*  Writing it down                             */
/* -------------------------------------------- */

/** What is in one list and not in the other, each as often as it is there. */
export function without(list, other) {
  const left = other.map((one) => json(one));
  return list.filter((one) => {
    const place = left.indexOf(json(one));
    if (place >= 0) left.splice(place, 1);
    return place < 0;
  });
}

/** An effect without what Foundry notes about it, and writes anew. */
export function sourceOf(effect) {
  const source = effect.toObject();
  delete source._stats;
  return source;
}

/** @returns {Step|null} */
function stepOf(document, path, value) {
  const [old, now] = [plain(getProperty(document._source, path)), plain(value)];
  if (isSame(old, now)) return null;
  const at = document.uuid;
  // Of a card in the chat nobody changes a part, so there is nothing to compare when it comes back.
  const isPart = [old, now].some((one) => one !== null && typeof one === "object");
  if (document.documentName === "ChatMessage" && isPart) return { at, path, old };
  if (typeof old === "number" && typeof now === "number") return { at, path, by: now - old };
  if (Array.isArray(old) && Array.isArray(now))
    return { at, path, added: without(now, old), removed: without(old, now) };
  return { at, path, old, now };
}

/** Of the turn order, which is written whole, the turns that a card gave or took. @returns {[string, Step][]} */
function turnSteps(fight, value) {
  const { round } = fight.system;
  return TURN_LISTS.flatMap((list) => {
    const step = stepOf(fight, `${TURN}.${list}`, value[list]);
    return step ? [[`${fight.uuid} ${step.path}`, { ...step, round }]] : [];
  });
}

/**
 * Effects get their id here, for they could not be found again.
 * @param {string|null} [own]  Id of the card that does all this, if it is new in this turn: it goes as a whole.
 * @returns {Step[]}
 */
function stepsOf(changes, others, own = null) {
  const steps = new Map();
  for (const { document, update } of changes) {
    if (document.documentName === "ChatMessage" && document.id === own) continue;
    for (const [path, value] of Object.entries(update)) {
      const isFight = document.documentName === "Combat";
      if (isFight && path === TURN) for (const [place, step] of turnSteps(document, value)) steps.set(place, step);
      if (isFight && !FIGHT_LISTS.includes(path)) continue;
      const step = stepOf(document, path, value);
      // A field may be named twice with the same value, see `groupUpdates`.
      if (step) steps.set(`${document.uuid} ${path}`, step);
    }
  }
  const more = others.map((operation) => {
    const { action, documentName, parent, data, ids } = operation;
    if (action === "create" && documentName === "ChatMessage") return { cards: data.map(({ _id }) => _id) };
    if (documentName !== "ActiveEffect") return null;
    if (action === "delete") {
      const lost = parent.effects.filter(({ id }) => ids.includes(id)).map(sourceOf);
      return { at: parent.uuid, lost };
    }
    operation.keepId = true;
    for (const one of data) one._id ??= foundry.utils.randomID();
    return { at: parent.uuid, made: data.map(({ _id }) => _id) };
  });
  return [...steps.values(), ...more.filter(Boolean)];
}

/** @returns {{ document: Combat, update: object }}  That something happened, as the last thing so far. */
const append = (fight, entry) => ({
  document: fight,
  update: { [`system.timeline.${nextNumber(fight.system.timeline)}`]: entry },
});

/** The entries since the last mark: of the turn in progress, or since the last one ended. */
export function openEntries({ system: { timeline } }) {
  const entries = Object.entries(timeline).map(([number, entry]) => ({ number, ...entry }));
  return entries.slice(entries.findLastIndex(({ mark }) => mark) + 1);
}

/** Whether a card that is there already is of another turn than the one in progress. */
const isLate = (fight, card) => !openEntries(fight).some((entry) => entry.card === card && !entry.late);

/**
 * Dice of one use, and what it did. In each fight it is of, for each may undo it.
 * @param {Combat[]} fights
 * @param {{ unit: string, item: string, card: string, isNew: boolean, isOfRound: boolean }} use
 * @param {(count: number, sides?: number) => number[]} roll  Real dice.
 * @param {{ mark: string, turn: string }|{}} [mark]  When it is a step of the fight.
 */
function followUse(fights, use, roll, mark = {}) {
  const lists = fights.map(readDice);
  const start = lists.map((list) => rollsFor(list, use)).find((rolls) => Object.keys(rolls).length) ?? {};
  let rolls = start;

  return {
    /**
     * Dice for one purpose, those that came before the use was undone first.
     * @param {string} purpose
     * @returns {(count: number, sides?: number) => number[]}
     */
    dice:
      (purpose) =>
      (count, sides = 6) => {
        const drawn = draw(rolls, `${purpose} d${sides}`, count, (more) => roll(more, sides));
        rolls = drawn.rolls;
        return drawn.faces;
      },

    /**
     * What to write besides, with what the use writes.
     * @param {Changes} changes
     * @param {object[]} others
     * @returns {Changes}
     */
    log(changes, others) {
      const { card, isNew } = use;
      // So that whoever undoes it in one fight finds it in the others.
      const shared = fights.length > 1 && { write: foundry.utils.randomID() };
      return fights.flatMap((fight, i) => {
        const late = !isNew && isLate(fight, card);
        const steps = stepsOf(changes, others, late ? null : card);
        if (!steps.length && rolls === start && !mark.mark) return [];
        if (late && rolls !== start) steps.push({ drawn: drawnBetween(start, rolls) });
        const entry = { card, steps: json(steps), ...(late && { late }), ...shared, ...mark };
        const dice = rolls !== start && writeDice(withRolls(lists[i], use, rolls));
        return [append(fight, entry), ...(dice ? [{ document: fight, update: dice }] : [])];
      });
    },
  };
}

/**
 * One use of a card, or what follows on it: its dice, and what it writes.
 * @param {object} use
 * @param {string} use.card   Id of its card in the chat, there already or not.
 * @param {import("../documents/units.mjs").Unit|null} use.unit  Who uses it. null when it is gone, or this is no card.
 * @param {boolean} [use.isNew]  It is being used now. Else it is there already, and may be from another turn.
 * @param {string} use.item   Uuid.
 * @param {(count: number, sides?: number) => number[]} use.roll  Real dice.
 * @param {{ unit: string, actor: string|null }} [use.owner]  How a card that is there already names its unit.
 */
export function followCard({ card, unit, item, isNew = false, roll, owner }) {
  const began = isNew ? [] : game.combats.contents.filter((fight) => hasBegun(fight, card));
  let fights = [...new Set([...(unit ? fightsOf(unit) : []), ...began])];
  // Of an earlier round, and a GM has taken the unit out since.
  if (!fights.length && owner) fights = game.combats.contents.filter((fight) => hasTakenPart(fight, owner));
  const isOfRound = isNew || began.length > 0;
  return followUse(fights, { unit: unit?.id ?? NOBODY, item, card, isNew, isOfRound }, roll);
}

/** Whether a card that is there was used in this round of the fight. */
const hasBegun = ({ system }, card) => Object.values(system.timeline).some((one) => one.card === card && !one.late);
/** Whether a unit was ever in a running fight, also when it is gone by now: the uuid of a copy begins with its token's. */
const hasTakenPart = ({ system }, { unit, actor }) =>
  system.hasBegun && system.entered.some((id) => id === actor || id === unit || id.startsWith(`${unit}.`));
/** Stands for a unit that is gone: a GM may still end its card, for which nothing is rolled. */
const NOBODY = "none";

/**
 * The start of a turn, whose dice come again like those of a card.
 * @param {Combat} fight
 * @param {string} unit  Id.
 * @param {string} card  Id of the request, and so of the card that tells of it.
 * @param {(count: number, sides?: number) => number[]} roll
 */
export const followStart = (fight, unit, card, roll) =>
  followUse([fight], { unit, card, item: "turnStart", isNew: true, isOfRound: true }, roll, {
    mark: "start",
    turn: unit,
  });

/**
 * What to write so that a step of the fight is on record, with what it did.
 * @param {Combat} fight
 * @param {{ mark: "end"|"cancel"|"resume", turn: string, card: string }} step  `turn` is the unit, `card` the request.
 * @param {{ changes: Changes, others: object[] }} [writes]
 * @returns {Changes}
 */
export const recordStep = (fight, step, { changes, others } = { changes: [], others: [] }) => [
  append(fight, { ...step, steps: json(stepsOf(changes, others)) }),
];

/** What to write when a round is over: nobody goes back to it. @returns {object}  An update of the fight. */
export function forgetRound({ system: { timeline, rolls, actions } }) {
  const { ForcedReplacement } = foundry.data.operators;
  const emptied = Object.entries({ timeline, rolls }).filter(([, record]) => Object.keys(record).length);
  return {
    ...Object.fromEntries(emptied.map(([field]) => [`system.${field}`, new ForcedReplacement({})])),
    ...(actions.length && { "system.actions": [] }),
  };
}

/** @returns {import("../rules/known-dice.mjs").KnownDice} */
export const readDice = ({ system }) =>
  Object.fromEntries(Object.entries(system.rolls).map(([key, one]) => [key, { ...one, rolls: JSON.parse(one.rolls) }]));
/** @param {import("../rules/known-dice.mjs").KnownDice} changed  @returns {object}  An update of the fight. */
export const writeDice = (changed) =>
  Object.fromEntries(
    Object.entries(changed).map(([key, one]) => [`system.rolls.${key}`, { ...one, rolls: json(one.rolls) }]),
  );

/**
 * What to write when entries were undone, or are no longer to be.
 * @param {Combat} fight
 * @param {(entry: Entry & { number: string }) => boolean} isMeant
 * @returns {Changes}
 */
export function forgetEntries(fight, isMeant) {
  const meant = Object.entries(fight.system.timeline).filter(([number, entry]) => isMeant({ number, ...entry }));
  if (!meant.length) return [];
  const gone = new foundry.data.operators.ForcedDeletion();
  return [{ document: fight, update: Object.fromEntries(meant.map(([key]) => [`system.timeline.${key}`, gone])) }];
}

/**
 * What to write when effects turn out never to have been given: that they ended is not to be undone any more. A fight knows
 * nothing of what a turn of another one ended.
 * @param {Combat} fight
 * @param {Set<string>} neverGiven  Uuids.
 * @param {(entry: Entry & { number: string }) => boolean} isGone  Entries that are forgotten anyway.
 * @returns {Changes}
 */
export function forgetLosses(fight, neverGiven, isGone) {
  if (!neverGiven.size) return [];
  const update = {};
  for (const [number, entry] of Object.entries(fight.system.timeline)) {
    if (isGone({ number, ...entry })) continue;
    const steps = JSON.parse(entry.steps);
    const left = steps.map(({ lost, ...step }) =>
      lost ? { ...step, lost: lost.filter(({ _id }) => !neverGiven.has(`${step.at}.ActiveEffect.${_id}`)) } : step,
    );
    if (!isSame(left, steps)) update[`system.timeline.${number}.steps`] = json(left);
  }
  return [{ document: fight, update }];
}

/**
 * What to write with boosts that are taken back by other means: that they were armed is no longer to be undone.
 * @param {Combat[]} fights
 * @param {string[]} cards
 * @returns {Changes}
 */
export const forgetCards = (fights, cards) =>
  fights.flatMap((fight) => forgetEntries(fight, ({ card }) => cards.includes(card)));

/* -------------------------------------------- */
/*  That it was used                            */
/* -------------------------------------------- */

/**
 * What to write, together with the action, so that it counts: for the use limit of the card, and as the action of the turn.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  That `mayActNow` lets pass.
 * @param {string} card  Id of its card in the chat.
 * @returns {{ document: Combat, update: object }[]}  For `applyChanges`.
 */
export const recordUse = (unit, item, card) =>
  fightsOf(unit).flatMap((fight) => {
    const { uses, actions } = fight.system;
    const use = useIn(fight, item);
    // Apart, for the cards that it sets off may have uses to add.
    return [
      ...(item.system.useLimit.times === null ? [] : [{ document: fight, update: { "system.uses": [...uses, use] } }]),
      ...(takesTurn(item.type)
        ? [{ document: fight, update: { "system.actions": [...actions, { turn: use.turn, card }] } }]
        : []),
    ];
  });

/**
 * What to write when a card that took the action of a turn did nothing after all, so that the turn has it again.
 * @param {string} card  Id of the card in the chat.
 * @returns {{ document: Combat, update: object }[]}
 */
export const freeAction = (card) =>
  game.combats.contents
    .filter(({ system }) => system.actions.some((one) => one.card === card))
    .map((fight) => {
      const left = fight.system.actions.filter((one) => one.card !== card);
      return { document: fight, update: { "system.actions": left } };
    });
