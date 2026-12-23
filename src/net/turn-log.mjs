/**
 * What the cards of the turn in progress did, so that cancelling the turn takes it back (rules-spec Q55). GM's client only,
 * loaded on demand with whatever writes to it.
 *
 * Every write of a card is looked at just before it goes out, whatever worked it out: what it changes on units, effects,
 * boosts, uses and other cards goes into `system.log` of the fight, in the same write. An entry holds changes, not states:
 * of a number the difference, of a list what came and went. So taking it back leaves alone what somebody else did meanwhile.
 *
 * When both touched the same thing:
 * - of a number, the other change stays and only the card's goes, down to 0 at most;
 * - a yes or no, or a word, goes back only if it still is as the card left it;
 * - turns that cards gave or took in another fight stay once that fight has another round;
 * - a condition that a card gave goes, also when a GM has changed its strength since;
 * - a condition that a card ended comes back unless the unit is under it again.
 *
 * @typedef {{ document: Document, update: object }[]} Changes  As `applyChanges` takes them, like `others`.
 *
 * @typedef {object} Entry
 * @property {string} card   Id of the card in the chat. Its first entry is that of its use, others are of a reroll or commit.
 * @property {string} steps  JSON of a list of `Step`, so that no path in it is taken for one of the fight.
 *
 * @typedef {{ cards: string[] }                                         Chat cards that were made.
 *   | { at: string, path: string, by: number }                         A number. `at` is the uuid of the document.
 *   | { at: string, path: string, added: any[], removed: any[] }       A list.
 *   | { at: string, path: string, round: number, added: string[], removed: string[] }  Turns given or taken in a fight.
 *   | { at: string, path: string, old: any, now: any }                 Anything else.
 *   | { at: string, made: string[] }                                   Effects given to an actor.
 *   | { at: string, lost: object[] }} Step                             Effects taken from it, whole.
 */
import { fightsOf } from "../documents/units.mjs";
import { afterCancel, draw, rollsFor, withRolls } from "../rules/known-dice.mjs";
import { takesTurn } from "../rules/turn-actions.mjs";
import { useIn } from "./turn-gate.mjs";

const getProperty = (object, path) => foundry.utils.getProperty(object, path);
const json = JSON.stringify;
const isSame = (a, b) => json(a) === json(b);
const plain = (value) => (value instanceof Set ? [...value] : value);

/** Of a fight only these are the doing of a card. The rest of the turn order goes back by its own rules. */
const FIGHT_LISTS = ["system.uses", "system.actions", "system.boosts"];
const TURN = "system.turn";
/** What cards give and take of it (given-turns.mjs). */
const TURN_LISTS = ["extra", "lost", "more"];

function find(uuid) {
  try {
    return foundry.utils.fromUuidSync(uuid);
  } catch {
    return null;
  }
}

/* -------------------------------------------- */
/*  Writing it down                             */
/* -------------------------------------------- */

/** What is in one list and not in the other, each as often as it is there. */
function without(list, other) {
  const left = other.map((one) => json(one));
  return list.filter((one) => {
    const place = left.indexOf(json(one));
    if (place >= 0) left.splice(place, 1);
    return place < 0;
  });
}

/** An effect without what Foundry notes about it, and writes anew. */
function sourceOf(effect) {
  const source = effect.toObject();
  delete source._stats;
  return source;
}

/** @returns {Step|null} */
function stepOf(document, path, value) {
  const [old, now] = [plain(getProperty(document._source, path)), plain(value)];
  if (isSame(old, now)) return null;
  const at = document.uuid;
  if (typeof old === "number" && typeof now === "number") return { at, path, by: now - old };
  if (Array.isArray(old) && Array.isArray(now))
    return { at, path, added: without(now, old), removed: without(old, now) };
  return { at, path, old: old ?? null, now };
}

/** Of the turn order, which is written whole, the turns that a card gave or took. @returns {[string, Step][]} */
function turnSteps(fight, value) {
  const { round } = fight.system;
  return TURN_LISTS.flatMap((list) => {
    const step = stepOf(fight, `${TURN}.${list}`, value[list]);
    return step ? [[`${fight.uuid} ${step.path}`, { ...step, round }]] : [];
  });
}

/** Effects get their id here, for they could not be found again. @returns {Step[]} */
function stepsOf(card, changes, others) {
  const steps = new Map();
  for (const { document, update } of changes) {
    if (document.documentName === "ChatMessage" && document.id === card) continue;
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

/**
 * One use of a card, or what follows on it, in the turn in progress: its dice, and what it writes.
 * @param {object} use
 * @param {string} use.card   Id of its card in the chat, there already or not.
 * @param {import("../documents/units.mjs").Unit|null} use.unit  Who uses it. null when it is gone.
 * @param {boolean} [use.isNew]  It is being used now. Else it is there already, and may be from another turn.
 * @param {string} use.item   Uuid.
 * @param {(count: number, sides?: number) => number[]} use.roll  Real dice.
 */
export function followCard({ card, unit, item, isNew = false, roll }) {
  // A card that waits longer than its turn is of no turn any more: that one ended with it as it was.
  const isLogged = ({ system }) => system.log.some((entry) => entry.card === card);
  const fights = isNew ? fightsOf(unit).filter((fight) => fight.actingUnit) : game.combats.contents.filter(isLogged);
  const lists = fights.map((fight) => readDice(fight));
  const known = lists.flat().find((one) => one.card === card);
  const use = { unit: unit?.id ?? known?.unit ?? "", item, card };
  const start = lists.map((list) => rollsFor(list, use)).find((rolls) => Object.keys(rolls).length) ?? {};
  let rolls = start;

  return {
    /**
     * Dice for one purpose, those that came before a cancelled turn first.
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
     * What to write besides, with what the card writes.
     * @param {Changes} changes
     * @param {object[]} others
     * @returns {Changes}
     */
    log(changes, others) {
      if (!fights.length) return [];
      const steps = stepsOf(card, changes, others);
      if (!steps.length && rolls === start) return [];
      const entry = { card, steps: json(steps) };
      return fights.map((fight, i) => ({
        document: fight,
        update: {
          "system.log": [...fight.system.log, entry],
          ...(rolls !== start && { "system.dice": writeDice(withRolls(lists[i], use, rolls)) }),
        },
      }));
    },
  };
}

const readDice = ({ system }) => system.dice.map((one) => ({ ...one, rolls: JSON.parse(one.rolls) }));
const writeDice = (list) => list.map((one) => ({ ...one, rolls: json(one.rolls) }));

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

/* -------------------------------------------- */
/*  Taking it back                              */
/* -------------------------------------------- */

/**
 * Everything as if the cards of the turn in progress had not been used, and their dice waiting for them.
 * @param {Combat} fight
 * @returns {{ turn: import("../rules/turn-order.mjs").TurnState, changes: Changes, others: object[] }}  `turn` is that of this
 *   fight without what they gave and took. It is not in `changes`, for whoever cancels writes the turn order.
 */
export function takeBack(fight) {
  const { log } = fight.system;
  const turn = { ...fight.system.turn };
  const cards = [...new Set(log.map(({ card }) => card))];
  const back = new Reversal();
  for (const { steps } of log.toReversed()) for (const step of JSON.parse(steps).toReversed()) back.undo(step);
  const { changes, others } = back.writes();
  for (const { document, update } of changes)
    for (const list of document === fight ? TURN_LISTS : []) {
      const path = `${TURN}.${list}`;
      if (path in update) turn[list] = update[path];
      delete update[path];
    }
  for (const one of game.combats.contents) changes.push(...forget(one, cards));
  return { turn, changes, others };
}

/** Another fight of the same units has them too. @returns {Changes} */
function forget(fight, cards) {
  const { log } = fight.system;
  const left = log.filter(({ card }) => !cards.includes(card));
  if (left.length === log.length) return [];
  return [
    { document: fight, update: { "system.log": left, "system.dice": writeDice(afterCancel(readDice(fight), cards)) } },
  ];
}

/**
 * What to write with boosts that are taken back by other means: that they were armed is no longer to be undone.
 * @param {Combat[]} fights
 * @param {string[]} cards
 * @returns {Changes}
 */
export const forgetCards = (fights, cards) =>
  fights.flatMap((fight) => {
    const left = fight.system.log.filter(({ card }) => !cards.includes(card));
    return left.length < fight.system.log.length ? [{ document: fight, update: { "system.log": left } }] : [];
  });

/** Goes back step by step from how things are, and tells in the end what is to be written. */
class Reversal {
  #cards = new Set();
  /** By uuid: the document, and the fields that change. */
  #fields = new Map();
  /** By uuid of the effect. Those that come back, and those that go. */
  #restored = new Map();
  #removed = new Map();

  /** @param {Step} step */
  undo(step) {
    if (step.cards) for (const id of step.cards) this.#cards.add(id);
    else if (step.made) this.#unmake(step);
    else if (step.lost) this.#restore(step);
    else this.#change(step);
  }

  #unmake({ at, made }) {
    const actor = find(at);
    for (const id of made) {
      const uuid = `${at}.ActiveEffect.${id}`;
      this.#restored.delete(uuid);
      this.#fields.delete(uuid);
      if (actor?.effects.some((effect) => effect.id === id)) this.#removed.set(uuid, { actor, id });
    }
  }

  #restore({ at, lost }) {
    const actor = find(at);
    if (actor) for (const source of lost) this.#restored.set(`${at}.ActiveEffect.${source._id}`, { actor, source });
  }

  #change({ at, path, by, added, removed, old, now, round }) {
    const restored = this.#restored.get(at)?.source;
    const document = restored ? null : find(at);
    if (!restored && !document) return;
    if (round !== undefined && document.system.round !== round) return;
    const fields = this.#fields.get(at)?.fields ?? {};
    const current = path in fields ? fields[path] : plain(getProperty(restored ?? document._source, path));
    let value = current;
    if (by !== undefined) value = current - by;
    else if (added) value = [...without(current, added), ...removed];
    else if (isSame(current, now)) value = old;
    if (restored) foundry.utils.setProperty(restored, path, value);
    else this.#fields.set(at, { document, fields: { ...fields, [path]: value } });
  }

  writes() {
    const changes = [];
    for (const { document, fields } of this.#fields.values()) {
      if (document.documentName === "ChatMessage" && this.#cards.has(document.id)) continue;
      const update = Object.fromEntries(
        Object.entries(fields)
          .map(([path, value]) => [path, typeof value === "number" ? inRange(document, path, value) : value])
          .filter(([path, value]) => !isSame(value, plain(getProperty(document._source, path)))),
      );
      changes.push({ document, update });
    }
    for (const id of this.#cards) {
      const document = game.messages.get(id);
      if (document) changes.push({ document, update: { "system.state": "cancelled" } });
    }
    const others = [];
    for (const { actor, id } of this.#removed.values())
      others.push({ action: "delete", documentName: "ActiveEffect", parent: actor, ids: [id] });
    for (const { actor, source } of this.#restored.values())
      if (!this.#isThere(actor, source))
        others.push({ action: "create", documentName: "ActiveEffect", parent: actor, data: [source], keepId: true });
    return { changes, others };
  }

  /** Whether somebody has given the unit the same again. */
  #isThere(actor, { _id, statuses }) {
    const effects = actor.effects.filter(({ uuid }) => !this.#removed.has(uuid));
    const held = new Set(effects.filter(({ active }) => active).flatMap((one) => [...one.statuses]));
    return effects.some(({ id }) => id === _id) || statuses.every((id) => held.has(id));
  }
}

/** Below 0, or above all wounds, only what somebody did meanwhile can lead. */
function inRange(document, path, value) {
  const most = path === "system.health.value" ? document._source.system.health.max : Infinity;
  return Math.min(Math.max(0, value), most);
}
