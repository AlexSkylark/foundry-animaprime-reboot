/**
 * The basic cards that every unit has. The old system gave each unit copies, and gave them again when an actor was made
 * from another one or came from a compendium, so some units have several sets, not all of the same age.
 *
 * Works on the records of a database: `!actors.items!<actor>.<card>` holds a card, and the actor the ids of its cards.
 */
import { isDeepStrictEqual } from "node:util";
import { isCopyOf, sourceOf } from "./documents.mjs";

/** The set of a unit, in the order of its sheet. */
function setFor(type, basicCards) {
  if (type === "goal") return [];
  const pack = type === "vehicle" ? "basic-vehicle-actions" : "basic-actions";
  return basicCards.filter((card) => card.pack === pack).toSorted((a, b) => a.sort - b.sort);
}

/** They do nothing any more, so they say nothing about the card. */
const OLD_SCRIPTS = ["scriptValidations", "scriptBeforeResolve", "scriptAfterResolve"];

const holdsNothing = (value) =>
  !value || (typeof value === "object" && Object.values(value).every((one) => !Array.isArray(one) || !one.length));

const isUpToDate = (item, card) =>
  Object.entries(card.system).every(([key, value]) => {
    if (OLD_SCRIPTS.includes(key)) return true;
    return key in item.system ? isDeepStrictEqual(item.system[key], value) : holdsNothing(value);
  });

/**
 * Notes the units with more than one set, and those whose cards are not as the new system has them.
 * @param {Map<string, object>} records  Of one database, converted. Changed unless `keep` is set.
 * @param {object} options
 * @param {object[]} options.basicCards
 * @param {boolean} options.keep  Otherwise units with more than one set get the present one instead, and what was in the old
 *   ones is lost. As the button on the sheet does, it takes every card marked as basic.
 * @param {import("./notes.mjs").Notes} options.notes
 * @returns {Map<string, Set<string>>} The ids of the cards that are gone, by the id of their actor.
 */
export function settleBasics(records, { basicCards, keep, notes }) {
  const gone = new Map();
  for (const [key, actor] of [...records]) {
    if (!key.startsWith("!actors!")) continue;
    const cards = setFor(actor.type, basicCards);
    const cardOf = (id) => records.get(`!actors.items!${actor._id}.${id}`);
    const ids = (actor.items ?? []).filter((id) => cardOf(id)?.system?.basic);
    const where = [actor.name];

    if (ids.length > cards.length && cards.length) {
      notes.add(keep ? "tooManyBasics" : "basicsRenewed", { where, was: ids.length, is: cards.length });
      if (keep) continue;
      const others = ids.map(cardOf).filter((item) => !cards.some((card) => isCopyOf(item, card)));
      if (others.length) notes.add("basicsGone", { where, cards: [...new Set(others.map(({ name }) => name))] });
      gone.set(actor._id, new Set(ids));
      removeCards(records, "actors", actor._id, gone.get(actor._id));
      const kept = actor.items.filter((id) => !gone.get(actor._id).has(id));
      const fresh = cards.map((card) => copyOf(card, kept));
      for (const card of fresh) records.set(`!actors.items!${actor._id}.${card._id}`, card);
      records.set(key, { ...actor, items: [...fresh.map(({ _id }) => _id), ...kept] });
      continue;
    }
    const outdated = ids
      .map(cardOf)
      .filter((item) => !cards.some((card) => isCopyOf(item, card) && isUpToDate(item, card)));
    if (outdated.length) notes.add("outdatedBasics", { where, cards: outdated.map(({ name }) => name) });
  }
  return gone;
}

/**
 * Takes the same cards out of what unlinked tokens changed about their actor. A changed card whose original is gone would
 * come back as one of the token's own.
 * @param {Map<string, object>} records  Of a database with scenes.
 * @param {Map<string, Set<string>>} gone
 */
export function forgetCards(records, gone) {
  for (const [key, delta] of [...records]) {
    if (!key.startsWith("!scenes.tokens.delta!") || !delta.items?.length) continue;
    const id = key.split("!")[2];
    const token = records.get(`!scenes.tokens!${id.split(".").slice(0, 2).join(".")}`);
    const cards = gone.get(token?.actorId);
    if (!cards) continue;
    removeCards(records, "scenes.tokens.delta", id, cards);
    records.set(key, { ...delta, items: delta.items.filter((one) => !cards.has(one)) });
  }
}

function removeCards(records, collection, owner, ids) {
  for (const key of [...records.keys()]) {
    const [, stored, id] = key.split("!");
    if (!stored.startsWith(`${collection}.items`) || !id.startsWith(`${owner}.`)) continue;
    if (ids.has(id.slice(owner.length + 1).split(".")[0])) records.delete(key);
  }
}

/** As Foundry stores a copy taken from the compendium. */
function copyOf(card, taken) {
  const { name, type, img, system, effects, flags, sort, _stats } = structuredClone(card);
  let { _id } = card;
  while (taken.includes(_id)) _id = _id.slice(1) + _id[0];
  return {
    ...{ _id, name, type, img, system, effects, flags, sort },
    folder: null,
    ownership: { default: 0 },
    _stats: { ..._stats, compendiumSource: sourceOf(card) },
  };
}
