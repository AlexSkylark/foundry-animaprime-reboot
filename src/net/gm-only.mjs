/**
 * Whether a value that only a GM may write (`gmOnlyFields` in system.json: scripts and the like) was written by one. Asked
 * on the GM's client before it goes by such a value, since then it would do a player's bidding with a GM's rights.
 *
 * Foundry's server guards these fields on world actors and their items, but not all that an unlinked token holds of its own:
 * docs/foundry-migration.md §3.8. So such a value is good only if the world actor, which is guarded, has the same, or if a
 * GM's page put it on record (gm-only-watch.mjs). `_stats.lastModifiedBy` proves nothing: any later edit by a GM, of the
 * name for instance, covers what a player wrote.
 *
 * The record is a flag of the token's scene, which players cannot write: `approved[token][card, or "actor"][field]`, the
 * value as JSON. It holds for that one token only.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { QueryRefusal } from "./queries.mjs";

/** The hook that says that a document is in doubt, on the page of the GM who was to use it. */
export const IN_DOUBT = `${SYSTEM_ID}.inDoubt`;

/** @param {Actor|Item} document  @returns {string[]} The fields of `system` that only a GM may write. */
export const fieldsOf = ({ documentName, type }) => game.system.documentTypes[documentName][type]?.gmOnlyFields ?? [];

/** Whether two stored values are the same, whatever the order of their keys. */
export function isSame(one, other) {
  if (one === other) return true;
  if (typeof one !== "object" || typeof other !== "object" || !one || !other) return false;
  const keys = Object.keys(one);
  return (
    Array.isArray(one) === Array.isArray(other) &&
    keys.length === Object.keys(other).length &&
    keys.every((key) => isSame(one[key], other[key]))
  );
}

/** What a field has on the world actor. That of a card which is not there, or is of another type, is empty. */
export function originalOf(document, field) {
  const { baseActor } = (document.actor ?? document).token;
  const origin = document.actor ? baseActor?.items.get(document.id) : baseActor;
  if (origin?.type === document.type) return origin._source.system[field];
  return document.system.schema.fields[field]?.getInitialValue({});
}

/** Whether a GM made a player an owner of this scene, who may then write its flags. */
export const isOpenToPlayers = (scene) =>
  game.users.some((user) => !user.isGM && scene.testUserPermission(user, "OWNER"));

/** What GMs approved for the token of this id in this scene. None of it counts where a player may write it. */
export const approvedFor = (scene, id) => (!isOpenToPlayers(scene) && scene.flags[SYSTEM_ID]?.approved?.[id]) || {};

/** Whether this value is the one on record. */
export const isOnRecord = (record, value) => Boolean(record) && isSame(JSON.parse(record), value);

/**
 * The fields of a document that a player may have written though only a GM may.
 * @param {Actor|Item} document
 * @returns {string[]}  None for a world actor and its items: the server guards those.
 */
export function inDoubt(document) {
  const { isToken, token } = document.actor ?? document;
  if (!isToken) return [];
  return fieldsOf(document).filter((field) => {
    const value = document._source.system[field];
    if (isSame(value, originalOf(document, field))) return false;
    const records = approvedFor(token.parent, token.id)[document.actor ? document.id : "actor"];
    return !isOnRecord(records?.[field], value);
  });
}

/** May the GM's client go by what this document says? If not, the GM is told. */
export function isTrusted(document, isAsked = false) {
  if (!inDoubt(document).length) return true;
  Hooks.callAll(IN_DOUBT, document, isAsked);
  return false;
}

/** Refuses a request that would go by what only a GM may write, but a player may have. @param {Actor|Item} document */
export function requireTrusted(document) {
  if (!isTrusted(document, true)) throw new QueryRefusal("ANIMAPRIME.GMOnly.Refused", { name: document.name });
}

/**
 * The same for the cards of an action.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item
 * @param {{ item: string }|null} [boost]  The boost it is used with, armed or as a card in the chat names it.
 */
export function requireTrustedCards(unit, item, boost) {
  for (const card of unit.actor.items) if ([item.uuid, boost?.item].includes(card.uuid)) requireTrusted(card);
}
