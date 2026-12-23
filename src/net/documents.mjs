/**
 * What a query handler needs to act on documents: find them, check the asker's rights, write the result.
 */
import { dateCards } from "./chat-time.mjs";
import { distrustPage } from "./connection.mjs";
import { groupUpdates, withDeadline } from "./logic.mjs";
import { QueryRefusal } from "./queries.mjs";
import { isAnswering } from "./window.mjs";

/**
 * Long enough for a slow server: until it answers, the next handler would read old values, so the queue waits. When the
 * connection drops meanwhile, the page reloads without waiting for this.
 */
const WRITE_TIMEOUT_MS = 30_000;

/**
 * The world document an asker's uuid points to. Refuses anything else, compendium documents included.
 * @param {unknown} uuid
 * @param {string} documentName  e.g. "Item"
 */
export function findDocument(uuid, documentName) {
  let found = null;
  try {
    if (typeof uuid === "string") found = foundry.utils.fromUuidSync(uuid);
  } catch {
    // A malformed uuid, or one inside a compendium.
  }
  if (found?.documentName !== documentName || found.pack) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  return found;
}

/**
 * May this user act for this document? True for a GM and for its owners. An item, effect or combatant follows its actor.
 * Proves nothing about a chat message: players own the messages they create.
 * @param {User} user  The user Foundry gave the handler, never one looked up from an id in the data
 */
export const mayActFor = (user, document) => document.testUserPermission(user, "OWNER");

/** Refuse the query unless the user may act for the document. */
export function requireOwner(user, document) {
  if (!mayActFor(user, document)) throw new QueryRefusal("ANIMAPRIME.Query.NotOwner");
}

/**
 * Write a result: one update per document, all in one request. Resolves only if everything asked for was written; an
 * update to the value a field already has counts as written.
 *
 * Nothing is written when any part is invalid, when the server refuses any part, or when this client no longer answers
 * for the GM. Two failures can leave a part written: a module's `preUpdate`, `preCreate` or `preDelete` hook that vetoes
 * one document, and a server that does not confirm in time; then this page reloads.
 *
 * To delete a key, give its path a `foundry.data.operators.ForcedDeletion`; the old `"-=key": null` is refused.
 *
 * For query handlers only: elsewhere this client may not be the one that answers.
 * @param {{ document: Document, update: Record<string, unknown> }[]} changes  See `groupUpdates`
 * @param {object[]} [others]  Creations and deletions to write with them, as `foundry.documents.modifyBatch` takes them
 */
export async function applyChanges(changes, others = []) {
  // What a token's copy inherits goes and comes with its actor: after that, the server cannot do the same to the copy.
  const isOfCopy = ({ parent }) => Boolean(parent?.isToken);
  const copiesFirst = others.toSorted((a, b) => isOfCopy(b) - isOfCopy(a));
  const operations = [...groupUpdates(changes), ...copiesFirst];
  dateCards(others);
  // Count first: modifyBatch takes out of the operations whatever it will not write, and says nothing.
  const changed = changes.filter(({ document, update }) => changesDocument(document, update));
  const expected = new Set(changed.map(({ document }) => document.uuid)).size + others.reduce(countValid, 0);

  if (!isAnswering()) throw new QueryRefusal("ANIMAPRIME.Query.Moved");
  const unconfirmed = new Error("The server did not confirm a change in time");
  let results;
  try {
    results = await withDeadline(foundry.documents.modifyBatch(operations), WRITE_TIMEOUT_MS, unconfirmed);
  } catch (error) {
    if (error === unconfirmed) distrustPage();
    throw error;
  }
  const written = results.flat().length;
  if (written < expected) throw new Error(`Only ${written} of ${expected} documents were written`);
}

/** Would this update change anything? Throws if it is invalid or names a field that does not exist. */
function changesDocument(document, update) {
  const state = { creation: false, model: document, source: document._source };
  const cleaned = document.constructor.cleanData(update, { partial: true }, state);
  for (const path of Object.keys(update)) {
    if (!foundry.utils.hasProperty(cleaned, path)) throw new Error(`${document.uuid} has no field "${path}"`);
  }
  const difference = document.updateSource(cleaned, { dryRun: true, clean: true, fallback: false });
  return !foundry.utils.isEmpty(difference);
}

/** Adds the documents an operation creates or deletes to the count. Throws if one to be created is invalid. */
function countValid(count, { action, documentName, parent, data, ids }) {
  if (action === "delete") return count + ids.length;
  if (action !== "create") throw new Error(`"${action}" does not belong here: pass updates as changes`);
  const DocumentClass = foundry.utils.getDocumentClass(documentName);
  for (const source of data) new DocumentClass(foundry.utils.deepClone(source), { parent, creation: true });
  return count + data.length;
}
