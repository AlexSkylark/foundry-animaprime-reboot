/**
 * Undoing what is on record (turn-log.mjs): of the cards of a turn that is cancelled, or of all that happened since a turn
 * began (rules-spec Q55 and Q70). GM's client only, with the queries that move a fight.
 *
 * When a card and somebody else touched the same thing:
 * - of a number, the other change stays and only the card's goes, down to 0 at most;
 * - a yes or no, or a word, goes back only if it still is as the card left it;
 * - turns that cards gave or took in another fight stay once that fight has another round;
 * - a condition that a card gave goes, also when a GM has changed its strength since;
 * - a condition that a card ended comes back unless the unit is under it again.
 *
 * @typedef {import("./turn-log.mjs").Changes} Changes
 * @typedef {import("./turn-log.mjs").Step} Step
 */
import { afterUndoing } from "../rules/known-dice.mjs";
import {
  TURN,
  TURN_LISTS,
  forgetEntries,
  isSame,
  openEntries,
  plain,
  readDice,
  without,
  writeDice,
} from "./turn-log.mjs";

function find(uuid) {
  try {
    return foundry.utils.fromUuidSync(uuid);
  } catch {
    return null;
  }
}

/**
 * @typedef {object} Undone
 * @property {import("../rules/turn-order.mjs").TurnState} turn  That of this fight without what was given and taken. It is not
 *   in `changes`, for whoever asks writes the turn order.
 * @property {Changes} changes
 * @property {object[]} others
 */

/**
 * Everything as if the cards of the turn in progress had not been used, and their dice waiting for them. What followed in
 * it on cards of earlier turns stays.
 * @param {Combat} fight
 * @returns {Undone & { isKept: boolean }}  `isKept`: the entries stay on record, and what undoes them must go there too,
 *   for something else came between.
 */
export function takeBack(fight) {
  const open = openEntries(fight);
  const undone = open.filter(({ late }) => !late);
  const isKept = undone.length > 0 && undone.length < open.length;
  return { ...undo(fight, undone, isKept), isKept };
}

/**
 * Everything as it was just after an entry, the dice of whatever came later waiting.
 * @param {Combat} fight
 * @param {number} start  Its number.
 * @returns {Undone}
 */
export function takeBackTo(fight, start) {
  const entries = Object.entries(fight.system.timeline).map(([number, entry]) => ({ number, ...entry }));
  return undo(
    fight,
    entries.filter(({ number }) => Number(number) > start),
  );
}

/** @param {(import("./turn-log.mjs").Entry & { number: string })[]} undone  @returns {Undone} */
function undo(fight, undone, isKept = false) {
  const turn = { ...fight.system.turn };
  const back = new Reversal();
  const later = [];
  for (const { card, steps } of undone.toReversed())
    for (const step of JSON.parse(steps).toReversed()) {
      if (step.drawn) later.push({ card, drawn: step.drawn });
      else back.undo(step);
    }
  const { changes, others } = back.writes();
  for (const { document, update } of changes)
    for (const list of document === fight ? TURN_LISTS : []) {
      const path = `${TURN}.${list}`;
      if (path in update) turn[list] = update[path];
      delete update[path];
    }
  // Another fight of the same unit has them on record too.
  const cards = undone.filter(({ late }) => !late).map(({ card }) => card);
  const writes = undone.map(({ write }) => write).filter(Boolean);
  const numbers = isKept ? [] : undone.map(({ number }) => number);
  for (const one of game.combats.contents) {
    const isMeant = ({ number, write }) => (one === fight ? numbers.includes(number) : writes.includes(write));
    const update = writeDice(afterUndoing(readDice(one), cards, later));
    changes.push(...forgetEntries(one, isMeant), { document: one, update });
  }
  return { turn, changes, others };
}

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
    const current =
      path in fields ? fields[path] : plain(foundry.utils.getProperty(restored ?? document._source, path));
    let value = current;
    if (by !== undefined) value = current - by;
    else if (added) value = [...without(current, added), ...removed];
    else if (now === undefined || isSame(current, now)) value = old;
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
          .filter(([path, value]) => !isSame(value, plain(foundry.utils.getProperty(document._source, path))))
          .map(([path, value]) => [path, whole(value)]),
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

/** For an update: Foundry would put an object together with what is there, and leave alone what is missing. */
function whole(value) {
  const { ForcedDeletion, ForcedReplacement } = foundry.data.operators;
  if (value === undefined) return new ForcedDeletion();
  return value !== null && typeof value === "object" && !Array.isArray(value) ? new ForcedReplacement(value) : value;
}

/** Below 0, or above all wounds, only what somebody did meanwhile can lead. */
function inRange(document, path, value) {
  const most = path === "system.health.value" ? document._source.system.health.max : Infinity;
  return Math.min(Math.max(0, value), most);
}
