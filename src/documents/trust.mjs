/**
 * Whether a value that only a GM may write (`gmOnlyFields` in system.json: scripts and the like) was written by one, and
 * what counts if not. Pure reading, the same on every page: all of it is there for players to read too.
 *
 * Foundry's server guards these fields on world actors and their items, but not all that an unlinked token holds of its own:
 * docs/foundry-migration.md §3.8. So such a value is good only if the world actor, which is guarded, has the same, or if a
 * GM's page put it on record (src/net/gm-only-watch.mjs). `_stats.lastModifiedBy` proves nothing: any later edit by a GM, of
 * the name for instance, covers what a player wrote.
 *
 * The record is a flag of the token's scene, which players cannot write: `approved[token][card, or "actor"][field]`, the
 * value as JSON. It holds for that one token only.
 *
 * Always the stored value, never the one after effects: a player may give their own actor any effect. That effects leave the
 * stored one alone is seen to in active-effect.mjs.
 */
import { SYSTEM_ID } from "../config/constants.mjs";

/** @param {Actor|Item} document  @returns {string[]} The fields of `system` that only a GM may write. */
export const fieldsOf = ({ documentName, type }) => game.system.documentTypes[documentName]?.[type]?.gmOnlyFields ?? [];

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
 * @param {string} [only]  Ask for this field alone.
 * @returns {string[]}  None for a world actor and its items: the server guards those.
 */
export function inDoubt(document, only) {
  const { isToken, token } = document.actor ?? document;
  if (!isToken) return [];
  return fieldsOf(document).filter((field) => {
    if (only && field !== only) return false;
    const value = document._source.system[field];
    if (isSame(value, originalOf(document, field))) return false;
    const records = approvedFor(token.parent, token.id)[document.actor ? document.id : "actor"];
    return !isOnRecord(records?.[field], value);
  });
}

/**
 * A GM-only value to go by without holding anything up: in doubt, that of the world actor. Nobody is told; see `isTrusted`
 * of src/net/gm-only.mjs.
 * @param {Actor|Item} document
 * @param {string} field
 */
export const trustedValue = (document, field) =>
  inDoubt(document, field).length ? originalOf(document, field) : document._source.system[field];
