/**
 * The basic action cards of an actor: given to a new one, restored when asked. GM's client only, because the mark on the
 * basic maneuver (`basicManeuver`) can be written by a GM alone.
 */
import { RETIRED_ACTOR_TYPES, SYSTEM_ID } from "../config/constants.mjs";
import { applyChanges, findDocument, requireOwner } from "./documents.mjs";
import { requireTrusted } from "./gm-only.mjs";
import { withDeadline } from "./logic.mjs";
import { QueryRefusal } from "./queries.mjs";

/** The queue waits for the cards, so they must not take for ever. */
const LOAD_TIMEOUT_MS = 5_000;

/* -------------------------------------------- */
/*  What an actor lacks                         */
/* -------------------------------------------- */

/**
 * Is it of a type that became the NPC? A copy goes with the actor it was made from. A server that is still running since
 * before the update does not know the new type, and would refuse it.
 */
export const isRetired = ({ type, isToken }) =>
  !isToken && RETIRED_ACTOR_TYPES.includes(type) && "npc" in game.model.Actor;

const isNew = (actor) => actor.flags[SYSTEM_ID]?.isNew === true;

/**
 * May this be a copy of the basic maneuver that lacks its mark? A player's client cannot copy the mark with the card.
 * @param {{ type: string, system?: object }} item  Or its stored data.
 */
export const mayLackMark = ({ type, system }) =>
  // eslint-disable-next-line no-restricted-syntax -- only whether there may be a mark to add
  type === "maneuver" && system?.basic === true && system.basicManeuver !== true;

/** Is there anything for `settleActor` to do? It may still find that there is not. */
export const needsSettling = (actor) => isRetired(actor) || isNew(actor) || actor.items.some(mayLackMark);

/* -------------------------------------------- */
/*  The cards of the compendium                 */
/* -------------------------------------------- */

/** @returns {Promise<Item[]>} The basic cards for this type of actor, as the compendium has them now. */
async function basicCardsFor(type) {
  if (type === "goal") return [];
  const pack = game.packs.get(`${SYSTEM_ID}.basic-${type === "vehicle" ? "vehicle-" : ""}actions`);
  const tooLong = new Error("The basic actions took too long to load");
  const cards = await withDeadline(pack.getDocuments(), LOAD_TIMEOUT_MS, tooLong);
  return cards.filter((card) => !card.invalid && card.system.basic);
}

/** The data of a new copy. It keeps `sort`: cards created together come back in any order, so nothing else holds it. */
function copyOf(card) {
  const { name, type, img, system, effects, flags, sort } = card.toObject();
  return { name, type, img, system, effects, flags, sort, _stats: { compendiumSource: card.uuid } };
}

const creationOf = (cards, actor) => ({
  action: "create",
  documentName: "Item",
  parent: actor,
  data: cards.map(copyOf),
});

/** A copy is known by where it came from, or by its name, which nobody translates. */
const isCopyOf = (item, card) => item._stats.compendiumSource === card.uuid || item.name === card.name;

/* -------------------------------------------- */
/*  The queries                                 */
/* -------------------------------------------- */

function findActor(uuid, user) {
  const actor = findDocument(uuid, "Actor");
  // Foundry keeps a copy in memory after the actor it was made from is deleted.
  if (actor.isToken && !actor.token.baseActor) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  requireOwner(user, actor);
  return actor;
}

/**
 * What makes an adversity or ally an NPC (ADR-0011). It keeps all it has, and its side: a neutral or secret token of an
 * ally was with the players, which that of an NPC is not.
 */
function npcChanges(actor) {
  const system = foundry.data.operators.ForcedReplacement.create(foundry.utils.deepClone(actor._source.system));
  const changes = [{ document: actor, update: { type: "npc", system } }];
  if (actor.type !== "ally") return changes;
  /* eslint-disable no-restricted-syntax -- not a side, but what stood in for one, of every token by itself */
  const isOpen = ({ disposition }) => Math.abs(disposition) !== 1;
  if (isOpen(actor._source.prototypeToken)) changes[0].update["prototypeToken.disposition"] = 1;
  const tokens = actor.getDependentTokens({ concreteOnly: true }).filter((token) => isOpen(token._source));
  return [...changes, ...tokens.map((document) => ({ document, update: { disposition: 1 } }))];
  /* eslint-enable no-restricted-syntax */
}

/**
 * Gives an actor what its creator's client could not: a new one its basic cards, a copy of the basic maneuver its mark, and
 * one of a retired type that of an NPC.
 * Asked by the GM's client itself (`actor-watch.mjs`). A repeat finds nothing left to do.
 * @param {{ actor: string }} data
 * @param {{ user: User }} context
 */
export async function settleActor(data, { user }) {
  const cards = await basicCardsFor(findActor(data?.actor, user).type);
  // It may have been deleted, or have got cards, while the compendium was read.
  const actor = findActor(data.actor, user);

  // eslint-disable-next-line no-restricted-syntax -- cards of the compendium
  const marked = cards.filter((card) => card.system.basicManeuver);
  const changes = actor.items
    .filter((item) => mayLackMark(item) && marked.some((card) => isCopyOf(item, card)))
    .map((item) => ({ document: item, update: { "system.basicManeuver": true } }));
  const others = [];
  if (isRetired(actor)) changes.push(...npcChanges(actor));
  if (isNew(actor)) {
    const noLongerNew = { [`flags.${SYSTEM_ID}.isNew`]: new foundry.data.operators.ForcedDeletion() };
    changes.push({ document: actor, update: noLongerNew });
    if (cards.length && !actor.items.some(({ isAction }) => isAction)) others.push(creationOf(cards, actor));
  }
  if (changes.length) await applyChanges(changes, others);
}

/**
 * Replaces the basic cards of an actor by fresh ones, as they are in the compendium. Every card marked as basic goes,
 * changed or not; no other card is touched.
 *
 * Ask twice: without `replace` nothing is written, and the answer says what would be. Show it, and once it is confirmed
 * ask again, with a new request id and the ids of `replaced`. If the basic cards are no longer those, it is refused.
 * That also makes a repeat harmless: the cards it names are gone.
 *
 * Refused while one of them waits in the chat for a choice: without its item nobody could make it any more.
 * @param {{ actor: string, replace?: string[] }} data
 * @param {{ user: User }} context  A GM, or an owner while the sheet is unlocked for them.
 * @returns {Promise<{ replaced: { id: string, name: string }[], added: { name: string }[] }>}  In the order of the sheet.
 */
export async function restoreBasics(data, { user }) {
  const cards = await basicCardsFor(findActor(data?.actor, user).type);
  const actor = findActor(data.actor, user);
  // eslint-disable-next-line no-restricted-syntax -- a player who may not is refused; who may is asked about below
  if (!user.isGM && !actor._source.system.enableEdit) throw new QueryRefusal("ANIMAPRIME.Basics.Locked");
  if (!user.isGM) requireTrusted(actor, "enableEdit");
  if (!cards.length) throw new QueryRefusal("ANIMAPRIME.Basics.None");

  const isWaiting = ({ author, system }) =>
    author?.isGM &&
    system?.state === "choosing" &&
    actor.items.some((item) => item.system.basic && item.uuid === system.item);
  if (game.messages.some(isWaiting)) throw new QueryRefusal("ANIMAPRIME.Basics.Waiting");

  const inOrder = (items) => items.toSorted((a, b) => a.sort - b.sort);
  const old = inOrder(actor.items.filter((item) => item.system.basic));
  const answer = {
    replaced: old.map(({ id, name }) => ({ id, name })),
    added: inOrder(cards).map(({ name }) => ({ name })),
  };
  if (data.replace === undefined) return answer;

  const ids = old.map(({ id }) => id);
  const asSeen = Array.isArray(data.replace) && new Set(data.replace).symmetricDifference(new Set(ids)).size === 0;
  if (!asSeen) throw new QueryRefusal("ANIMAPRIME.Basics.Changed");
  const deletion = { action: "delete", documentName: "Item", parent: actor, ids };
  await applyChanges([], [deletion, creationOf(cards, actor)]);
  return answer;
}
