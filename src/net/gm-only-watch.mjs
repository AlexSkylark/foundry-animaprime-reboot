/**
 * Keeps the record that src/documents/trust.mjs reads: what this GM writes on an unlinked token, and only a GM may, is put on it. And
 * asks the GM about a document that is in doubt. Nothing here changes a card or takes a decision by itself. GM's client only.
 *
 * Each GM's page writes down what it did itself, right after it. A page that closes in between, or a module that changes
 * the cards through their token, leaves a value without a record: then the GM is asked.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import {
  approvedFor,
  fieldsOf,
  inDoubt,
  isOnRecord,
  isOpenToPlayers,
  isSame,
  originalOf,
} from "../documents/trust.mjs";
import { nameOf } from "../documents/units.mjs";
import { IN_DOUBT } from "./gm-only.mjs";

const KEY = "ANIMAPRIME.GMOnly.";
/** What an update brings along from this page to its answer: how things were before, by uuid. */
const BEFORE = `${SYSTEM_ID}Before`;

const valueOf = (document, field) => document._source.system[field];
const tokenOf = (document) => (document.actor ?? document).token;
const placeOf = (document) => (document.actor ? document.id : "actor");
/** Its GM-only values, all or those that `select` wants. */
const valuesOf = (document, select = () => true) =>
  Object.fromEntries(
    fieldsOf(document)
      .filter(select)
      .map((field) => [field, valueOf(document, field)]),
  );

/** The unlinked tokens, on every scene, that hold a card of their own: any, or the one with this id. */
const holders = (isMeant = () => true) =>
  game.scenes.contents.flatMap(({ tokens }) =>
    tokens.filter(
      (token) =>
        !token.actorLink &&
        token.baseActor &&
        token._source.delta?.items?.some((item) => !item._tombstone && isMeant(item, token)),
    ),
  );

/* -------------------------------------------- */
/*  The record                                  */
/* -------------------------------------------- */

/**
 * @param {Actor|Item} document  Of an unlinked token.
 * @param {Record<string, unknown>} values  By field. `undefined` takes an earlier approval back.
 */
async function approve(document, values) {
  const token = tokenOf(document);
  const entries = Object.entries(values).map(([field, value]) => [field, JSON.stringify(value) ?? ""]);
  if (!entries.length) return;
  const path = `flags.${SYSTEM_ID}.approved.${token.id}.${placeOf(document)}`;
  try {
    await token.parent.update({ [path]: Object.fromEntries(entries) });
  } catch (error) {
    // It is asked about when it is used.
    console.warn(`${SYSTEM_ID} | What a GM wrote on ${document.uuid} could not be put on record.`, error);
  }
}

/** Copies that kept an older version of a card of the world actor were in order, and stay so when that one changes. */
function keepOnCopies(card, before) {
  for (const { actor } of holders((item, token) => item._id === card.id && token.baseActor === card.actor)) {
    const copy = actor.items.get(card.id);
    if (!copy) continue;
    const isAsBefore = (field) => field in before && isSame(before[field], valueOf(copy, field));
    approve(copy, valuesOf(copy, isAsBefore));
  }
}

function beforeUpdate(document, changed, options) {
  const { isToken } = document.actor ?? document;
  if (document.pack || !changed.system || !(isToken || document.actor)) return;
  const values = valuesOf(document, (field) => field in changed.system);
  if (!Object.keys(values).length) return;
  const before = isToken ? { doubted: inDoubt(document) } : { values };
  options[BEFORE] = { ...options[BEFORE], [document.uuid]: before };
}

function afterUpdate(document, changed, options, userId) {
  const before = userId === game.user.id && options[BEFORE]?.[document.uuid];
  if (!before) return;
  const values = valuesOf(document, (field) => field in (changed.system ?? {}));
  if (before.values) {
    keepOnCopies(document, Object.fromEntries(Object.keys(values).map((field) => [field, before.values[field]])));
    return;
  }
  // Of a script in doubt the GM may have changed one part, and what a player wrote in another is still there.
  for (const field of before.doubted) if (values[field] && typeof values[field] === "object") values[field] = undefined;
  approve(document, values);
}

function afterCreation(card, _options, userId) {
  if (userId !== game.user.id || card.pack || !card.actor?.isToken) return;
  const doubted = inDoubt(card);
  approve(
    card,
    valuesOf(card, (field) => doubted.includes(field)),
  );
}

/** Whoever did it: a player may delete a card, and what stood on the world actor was in order. */
function afterDeletion(card) {
  if (game.user.isActiveGM && !card.pack && card.actor) keepOnCopies(card, valuesOf(card));
}

/** The ids of tokens that a scene has a record of. */
const onRecord = (scene) => Object.keys(scene.flags[SYSTEM_ID]?.approved ?? {});

/** A token pasted or duplicated by a GM: what was approved for the one it was copied from is approved for this one. */
async function afterToken(token, _options, userId) {
  if (userId !== game.user.id || token.actorLink || !token.baseActor) return;
  const known = game.scenes.contents.flatMap((scene) => onRecord(scene).map((id) => approvedFor(scene, id)));
  if (!known.length) return;
  for (const document of [token.actor, ...token.actor.items]) {
    const isKnown = (field) =>
      known.some((records) => isOnRecord(records[placeOf(document)]?.[field], valueOf(document, field)));
    await approve(document, valuesOf(document, isKnown));
  }
}

/** Records of tokens that are gone. Not before the page is loaded anew: until then a deleted token can come back. */
async function forgetGone() {
  if (!game.user.isActiveGM) return;
  for (const scene of game.scenes.contents) {
    const kept = scene.tokens.map(({ id }) => id);
    const drop = (id) => [`flags.${SYSTEM_ID}.approved.${id}`, new foundry.data.operators.ForcedDeletion()];
    const gone = onRecord(scene).filter((id) => !kept.includes(id));
    if (!gone.length) continue;
    try {
      await scene.update(Object.fromEntries(gone.map(drop)));
    } catch (error) {
      console.warn(`${SYSTEM_ID} | Records of ${scene.uuid} could not be cleared.`, error);
    }
  }
}

/* -------------------------------------------- */
/*  A card or an actor that would be copied     */
/* -------------------------------------------- */

const isCopyOf = (document, { name, type, system }) => {
  if (document.type !== type || document.name !== name) return false;
  const doubted = Object.entries(doubtedValues(document));
  return doubted.length > 0 && doubted.every(([field, value]) => isSame(value, system?.[field]));
};

/** The card in doubt that this data was copied from. A copy made by a GM would no longer tell that a player wrote it. */
const cardInDoubt = (source) =>
  holders()
    .flatMap(({ actor }) => [...actor.items])
    .find((card) => isCopyOf(card, source));

/** The same for an actor. */
const actorInDoubt = (source) =>
  game.scenes.contents
    .flatMap(({ tokens }) =>
      tokens.filter(({ actorLink, baseActor, _source }) => !actorLink && baseActor && _source.delta),
    )
    .map(({ actor }) => actor)
    .find((actor) => isCopyOf(actor, source));

/** @returns {false|void} False stops the creation. */
function beforeCreation({ documentName, _source }) {
  const cards = documentName === "Item" ? [_source] : _source.items;
  const doubted = cards.map(cardInDoubt).find(Boolean) ?? (documentName === "Actor" && actorInDoubt(_source));
  if (!doubted) return;
  ui.notifications.warn(`${KEY}NotCopied`, { format: { name: doubted.name }, console: false });
  ask(doubted);
  return false;
}

/* -------------------------------------------- */
/*  Asking the GM                               */
/* -------------------------------------------- */

/**
 * What the GM is being asked about, and what they left for later, with the values it was about. For the whole page: `src/gm-actors.mjs`, with this file
 * in it, is always loaded from the same address.
 */
const asking = new Set();
const later = new Map();

const doubtedValues = (document) => {
  const fields = inDoubt(document);
  return valuesOf(document, (field) => fields.includes(field));
};

/** The text of the question, as HTML. */
function describe(document, fields, isOpen) {
  const { escapeHTML } = foundry.utils;
  const say = (key, data) => game.i18n.localize(KEY + key, data);
  const token = tokenOf(document);
  const unit = nameOf({ token, actor: token.actor });
  const names = [...new Set(fields.map((field) => say(`Field.${field}`)))].join(", ");
  const writer = document.actor && game.users.get(document._stats?.lastModifiedBy);
  const lines = [
    say("Doubt", { name: document.name, unit, scene: token.parent.name, fields: names }),
    writer && say("SavedBy", { user: writer.name }),
    say(isOpen ? "SceneOpen" : document.actor ? "Decide" : "DecideActor"),
  ];
  const paragraphs = lines.filter(Boolean).map((line) => `<p>${escapeHTML(line)}</p>`);
  return [`<p>${document.toAnchor().outerHTML}</p>`, ...paragraphs].join("");
}

/** Shows what is in doubt and does what the GM decides. */
async function ask(document) {
  const { uuid } = document;
  const fields = inDoubt(document);
  if (asking.has(uuid) || !fields.length) return;
  asking.add(uuid);
  try {
    // What a player changes while the GM looks is not approved with it.
    const seen = foundry.utils.deepClone(doubtedValues(document));
    const isOpen = isOpenToPlayers(tokenOf(document).parent);
    const button = (action, more) => ({ action, label: `${KEY}Button.${action}`, ...more });
    const answer = await foundry.applications.api.DialogV2.wait({
      window: { title: `${KEY}Title`, icon: "fa-solid fa-shield-halved" },
      position: { width: 480 },
      content: describe(document, fields, isOpen),
      buttons: [button("restore"), ...(isOpen ? [] : [button("keep")]), button("later", { default: true })],
    });
    // Foundry makes the documents of a token anew after some changes.
    const now = foundry.utils.fromUuidSync(uuid);
    if (answer === "keep" && now) await approve(now, seen);
    else if (answer === "restore" && now) {
      const original = fields.map((field) => [field, originalOf(now, field)]);
      await now.update({ system: Object.fromEntries(original.filter(([, value]) => value !== undefined)) });
    } else later.set(uuid, seen);
  } finally {
    asking.delete(uuid);
  }
}

/** Call once `src/gm.mjs` is loaded. */
export function watchGMOnly() {
  for (const name of ["Item", "Actor"]) {
    Hooks.on(`preUpdate${name}`, beforeUpdate);
    Hooks.on(`update${name}`, afterUpdate);
    Hooks.on(`preCreate${name}`, beforeCreation);
  }
  Hooks.on("createItem", afterCreation);
  Hooks.on("deleteItem", afterDeletion);
  Hooks.on("createToken", afterToken);
  // Cards that fire by themselves and turns are met again and again; a card that somebody uses is worth another question.
  Hooks.on(IN_DOUBT, (document, isAsked) => {
    if (isAsked || !isSame(later.get(document.uuid), doubtedValues(document))) ask(document);
  });
  forgetGone();
}
