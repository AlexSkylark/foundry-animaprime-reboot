/**
 * Undoing what is on record (turn-log.mjs): of the cards of a turn that is cancelled, or of all that happened since a turn
 * began (rules-spec Q55 and Q70). GM's client only, with the queries that move a fight.
 *
 * When a card and somebody else touched the same thing:
 * - of a number, the other change stays and only the card's goes, down to 0 at most;
 * - a yes or no, or a word, goes back only if it still is as the card left it;
 * - turns that cards gave or took in another fight stay once that fight has another round;
 * - a condition that a card gave goes, also when a GM has changed its strength since;
 * - a condition that a card ended comes back unless the unit is under it again;
 * - one that is back already, for the turn in which it ended was cancelled, stays, and what steps before that turn did to
 *   it is undone; what somebody changed since stays, also that they ended it.
 *
 * @typedef {import("./turn-log.mjs").Changes} Changes
 * @typedef {import("./turn-log.mjs").Step} Step
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { afterUndoing } from "../rules/known-dice.mjs";
import {
  TURN,
  TURN_LISTS,
  forgetEntries,
  forgetLosses,
  isSame,
  openEntries,
  plain,
  readDice,
  sourceOf,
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
    if (one !== fight) changes.push(...forgetLosses(one, back.neverGiven, isMeant));
  }
  return { turn, changes, others };
}

/** Goes back step by step from how things are, and tells in the end what is to be written. */
class Reversal {
  #cards = new Set();
  /** By uuid: the document, and the fields that change. */
  #fields = new Map();
  /** By uuid of the effect. Those that come back, and those that go; who is in both was away in between, and stays. */
  #restored = new Map();
  #removed = new Map();
  /** By uuid of an effect that came back, how it was when it did, with what somebody has changed in it since. */
  #cameBack = new Map();
  /** Uuids of effects that somebody else has ended since they were given. */
  #endedSince = new Set();
  /** Uuids of the effects that were not there yet. */
  neverGiven = new Set();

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
      const effect = actor?.effects.find((one) => one.id === id);
      const known = this.#restored.get(uuid);
      if (known) this.#cameBack.set(uuid, asItWas(known));
      else if (effect) {
        const source = sourceOf(effect);
        for (const [path, value] of Object.entries(this.#fields.get(uuid)?.fields ?? {}))
          foundry.utils.setProperty(source, path, value);
        this.#cameBack.set(uuid, source);
      } else this.#endedSince.add(uuid);
      this.neverGiven.add(uuid);
      this.#fields.delete(uuid);
      this.#restored.delete(uuid);
      if (effect) this.#removed.set(uuid, { actor, id, effect });
    }
  }

  #restore({ at, lost }) {
    const actor = find(at);
    for (const source of lost) {
      const uuid = `${at}.ActiveEffect.${source._id}`;
      this.neverGiven.delete(uuid);
      if (actor && !this.#endedSince.has(uuid))
        this.#restored.set(uuid, { actor, source, cameBack: this.#cameBack.get(uuid), values: new Map() });
    }
  }

  #change({ at, path, by, added, removed, old, now, round }) {
    const known = this.#restored.get(at);
    const restored = known?.source;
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
    if (restored) {
      known.values.set(path, [...(known.values.get(path) ?? [current]), value]);
      foundry.utils.setProperty(restored, path, value);
    } else this.#fields.set(at, { document, fields: { ...fields, [path]: value } });
  }

  writes() {
    const changes = [];
    // The server refuses to delete and create the same document in one go.
    const staying = [...this.#removed.keys()].filter((uuid) => this.#restored.has(uuid));
    for (const { document, fields } of [...this.#fields.values(), ...staying.map((uuid) => this.#fieldsOf(uuid))]) {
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
    for (const [uuid, { actor, id }] of this.#removed)
      if (!staying.includes(uuid))
        others.push({ action: "delete", documentName: "ActiveEffect", parent: actor, ids: [id] });
    for (const [uuid, known] of this.#restored) {
      if (staying.includes(uuid)) continue;
      const { actor } = known;
      const source = asItWas(known);
      if (!this.#isThere(actor, source))
        others.push({ action: "create", documentName: "ActiveEffect", parent: actor, data: [source], keepId: true });
    }
    return { changes, others };
  }

  /** Of an effect that stays, what steps change in effects. */
  #fieldsOf(uuid) {
    const { statuses, flags } = asItWas(this.#restored.get(uuid));
    const fields = { statuses, [`flags.${SYSTEM_ID}`]: flags?.[SYSTEM_ID] };
    return { document: this.#removed.get(uuid).effect, fields };
  }

  /** Whether somebody has given the unit the same again. */
  #isThere(actor, { _id, statuses }) {
    const effects = actor.effects.filter(({ uuid }) => !this.#removed.has(uuid));
    const held = new Set(effects.filter(({ active }) => active).flatMap((one) => [...one.statuses]));
    return effects.some(({ id }) => id === _id) || statuses.every((id) => held.has(id));
  }
}

/**
 * An effect that a step had ended, with what was undone in it. If it had come back since, that is how it is now, and only
 * what steps changed before goes back in it: a value that it never had by them is somebody's own, and stays.
 * @param {{ source: object, cameBack?: object, values: Map<string, any[]> }} known  `values` by path: all that it had while
 *   its steps were undone, the last one being that of the source.
 */
function asItWas({ source, cameBack, values }) {
  if (!cameBack) return source;
  for (const [path, had] of values) {
    const now = plain(foundry.utils.getProperty(cameBack, path));
    if (had.some((value) => isSame(value, now))) foundry.utils.setProperty(cameBack, path, had.at(-1));
  }
  return cameBack;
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
