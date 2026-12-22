/**
 * The queries that use a card, check a skill, roll for luck, roll again and commit (rules-spec §4 and §9). A handler fetches, asks
 * src/net/action-logic.mjs what happens, and writes it in one go; nothing is decided here.
 *
 * All are safe to repeat, also when this client has forgotten the request: a new card has the id of the request, and
 * a waiting card says itself how far it has come.
 *
 * @typedef {object} ActionAnswer
 * @property {string} message  Uuid of the card.
 * @property {"pending"|"committed"|"cancelled"} state
 * @property {import("./action-checks.mjs").Notice[]} notices  What the asker should be told.
 */
import { MOST_TARGETS } from "../data/roll-record.mjs";
import { distinctUnits, findActingUnit, findUnit, nameOf, unitOfCard } from "../documents/units.mjs";
import {
  commitCard,
  prepareAction,
  prepareLuckRoll,
  prepareReroll,
  prepareSkillCheck,
  targetsOf,
} from "./action-logic.mjs";
import { describeBeing, describeCard, writesFor } from "./beings.mjs";
import { applyChanges, findDocument, mayActFor, requireOwner } from "./documents.mjs";
import { QueryRefusal } from "./queries.mjs";

/** The kinds of cards that may wait for a reroll or the commit. */
const ROLL_CARDS = ["skill", "maneuver", "strike", "achievement"];

/**
 * @typedef {object} Gates  What later packages know. Each is asked on the GM's client, before anything is spent.
 * @property {(unit: import("../documents/units.mjs").Unit, item: Item) => import("./action-checks.mjs").Notice|null} mayActNow
 *   Why the unit may not use this card now, or null: its turn and how often the card was used (turn-gate.mjs), and an armed
 *   boost that does not fit (WP-019).
 * @property {(unit: import("../documents/units.mjs").Unit, item: Item) => { document: Document, update: object }[]} recordUse
 *   What to write with the action so that this use counts.
 * @property {(unit: import("../documents/units.mjs").Unit) => { item: string, name: string }|null} armedBoost
 *   The boost the unit plays its next action with (WP-019).
 */

/** @param {Partial<Gates>} [gates]  @returns {Record<string, Function>} handlers for `registerQueries` */
export function actionQueries({ mayActNow = () => null, recordUse = () => [], armedBoost = () => null } = {}) {
  return {
    /**
     * @param {{ unit: string, item: string, style?: string, targets?: { unit: string }[], mode?: string }} data  Each
     *   target with what was chosen for it, see `readChoice` in action-logic.mjs. For `mode` see `audienceOf`.
     * @returns {Promise<ActionAnswer>}
     */
    async useAction(data, context) {
      const known = answerIfKnown(context);
      if (known) return known;
      const { unit, item } = findPlayed(data, context.user);
      if (!item?.isAction) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
      const { targets, choices } = findTargets(data.targets, context.user);
      refuseIf(mayActNow(unit, item));

      const prepared = prepareAction({
        card: describeCard(item),
        owner: describeBeing(unit),
        targets: targets.map(describeBeing),
        choices: { style: data.style, targets: choices },
      });
      const extra = { boost: armedBoost(unit) };
      return post(prepared, [unit, ...targets], context, data.mode, extra, recordUse(unit, item));
    },

    /**
     * @param {{ unit: string, item: string|null, difficulty: number, help: boolean, mode?: string }} data  `item` null
     *   without a trait. For `mode` see `audienceOf`.
     * @returns {Promise<ActionAnswer>}
     */
    async checkSkill(data, context) {
      const known = answerIfKnown(context);
      if (known) return known;
      const { unit, item } = findPlayed(data, context.user);
      if (item && item.type !== "skill") throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
      const skill = item && { uuid: item.uuid, name: item.name, img: item.img, rating: item.system.rating };
      const { difficulty, help } = data;
      const prepared = prepareSkillCheck({ owner: describeBeing(unit), skill, difficulty, help });
      return post(prepared, [unit], context, data.mode);
    },

    /**
     * @param {{ unit: string, mode?: string }} data  For `mode` see `audienceOf`.
     * @returns {Promise<ActionAnswer>}
     */
    async rollLuck(data, context) {
      const known = answerIfKnown(context);
      if (known) return known;
      const { unit } = findPlayed({ unit: data?.unit, item: null }, context.user);
      return post(prepareLuckRoll({ owner: describeBeing(unit) }), [unit], context, data.mode);
    },

    /**
     * @param {{ message: string, rerolls: number }} data  How often the card had been rerolled when the player asked.
     * @returns {Promise<ActionAnswer>}
     */
    async rerollCard(data, { user }) {
      const { message, waiting, units } = findCard(data, user);
      // Asked for before, by this request or by somebody else who saw the same roll.
      if (waiting.system.rerolls > data.rerolls) return answerFor(message);
      requirePending(waiting, data.rerolls);
      const { system, changes, notices } = roll(prepareReroll(waiting), waiting.system.name);
      return update(message, system, changes, units, notices);
    },

    /**
     * @param {{ message: string, rerolls: number }} data  As for `rerollCard`: nobody commits a roll they have not seen.
     * @returns {Promise<ActionAnswer>}
     */
    async commitCard(data, { user }) {
      const { message, waiting, units } = findCard(data, user);
      if (waiting.system.state === "committed") return answerFor(message);
      requirePending(waiting, data.rerolls);
      const { system, changes, notices } = commitCard(waiting);
      return update(message, system, changes, units, notices);
    },
  };
}

/* -------------------------------------------- */
/*  Reading the request                         */
/* -------------------------------------------- */

function refuseIf(notice) {
  if (notice) throw new QueryRefusal(notice.key, notice.data);
}

/** The unit that acts and the item it uses, which must be its own: a card is paid by whoever has it. */
function findPlayed(data, user) {
  const unit = findActingUnit(data?.unit);
  if (!unit) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  requireOwner(user, unit.actor);
  const item = data.item === null ? null : findDocument(data.item, "Item");
  if (item && item.parent?.uuid !== unit.id) throw new QueryRefusal("ANIMAPRIME.Refusal.NotItsCard");
  return { unit, item };
}

/**
 * Whether a user could have marked this token on their screen. A player sees the scenes Foundry's navigation offers
 * them, and the one a GM or a teleporter has pulled them to: there they have a token of theirs to look through.
 * `viewedScene` is what the player's own client reports, so it is not enough by itself.
 *
 * What walls, light and fog hide is known on the player's client alone and not checked, nor is the level in view.
 */
function mayAimAt(user, { hidden, parent: scene }) {
  if (user.isGM) return true;
  if (hidden) return false;
  if (scene.active || scene.testUserPermission(user, "LIMITED")) return true;
  // Foundry calls everybody the owner of a token that has no actor.
  const isTheirs = (token) => Boolean(token.actor) && token.testUserPermission(user, "OBSERVER");
  return user.viewedScene === scene.id && scene.tokens.some(isTheirs);
}

/**
 * The beings aimed at, each once, with what was chosen for each. Of two tokens of one being the first counts.
 * What a player cannot aim at is refused like what does not exist: not even that it is there may be told.
 */
function findTargets(asked = [], user) {
  if (!Array.isArray(asked)) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  if (asked.length > MOST_TARGETS) throw new QueryRefusal("ANIMAPRIME.Target.tooMany", { most: MOST_TARGETS });
  const found = asked.map((choice) => {
    const unit = findUnit(choice?.unit);
    if (!unit || !mayAimAt(user, unit.token)) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
    return { unit, choice };
  });
  // Targets are marked on the scene in view, and there is only one.
  const scenes = new Set(found.map(({ unit }) => unit.token.parent));
  if (scenes.size > 1 && !user.isGM) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  const targets = distinctUnits(found.map(({ unit }) => unit));
  return { targets, choices: targets.map((target) => found.find(({ unit }) => unit === target).choice) };
}

/** Players own the messages they create, so only a GM's message is a card (ADR-0008). */
const isCard = (message) => Boolean(message.author?.isGM && message.type !== "base" && message.system?.unit);

/** Nobody decides about a roll they are not shown: of a blind one, that leaves the GM. */
const maySee = (user, { whisper }) => user.isGM || !whisper.length || whisper.includes(user.id);

/** A card that waits, for whoever may act for its unit. When that is gone, only a GM can still end it. */
function findCard(data, user) {
  const message = findDocument(data?.message, "ChatMessage");
  if (!isCard(message) || !ROLL_CARDS.includes(message.type) || !maySee(user, message))
    throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  const { type } = message;
  const system = message.system.toObject();
  const unit = unitOfCard(system);
  if (!(unit ? mayActFor(user, unit.actor) : user.isGM)) throw new QueryRefusal("ANIMAPRIME.Query.NotOwner");

  const targets = targetsOf(type, system).map(unitOfCard);
  const describe = (one) => one && describeBeing(one);
  return {
    message,
    waiting: { type, system, owner: describe(unit), targets: targets.map(describe) },
    units: [unit, ...targets].filter(Boolean),
  };
}

function requirePending({ system }, rerolls) {
  if (system.state !== "pending") throw new QueryRefusal("ANIMAPRIME.Refusal.NotPending");
  if (system.rerolls !== rerolls) throw new QueryRefusal("ANIMAPRIME.Refusal.RolledAgain");
}

/* -------------------------------------------- */
/*  Rolling and writing                         */
/* -------------------------------------------- */

export const rollDice = (count) => {
  const die = new foundry.dice.terms.Die({ faces: 6 });
  return Array.from({ length: count }, () => die.randomFace());
};

/** Rolls what was prepared, here on the GM's client, and says so when the technical limit left dice out. */
function roll({ refused, roll: prepared }, name) {
  refuseIf(refused);
  const { dice, cut, finish } = prepared;
  if (cut) ui.notifications.warn(game.i18n.localize("ANIMAPRIME.Action.DiceCut", { name, count: cut }));
  return finish(dice.map(rollDice));
}

/** @returns {ActionAnswer} */
const answerFor = (message, notices = []) => ({ message: message.uuid, state: message.system.state, notices });

/** The answer to a request whose card is already there. */
function answerIfKnown({ user, requestId }) {
  const message = game.messages.get(requestId);
  if (!message) return null;
  if (!isCard(message) || message.system.user !== user.id) throw new Error(`${message.uuid} is not of this request`);
  return answerFor(message);
}

/**
 * Who is shown a new card, by the visibility its asker has chosen for the chat. Foundry's own `applyMode` would take the
 * GM, who writes the message, for the one who rolls. That GM sees every card, "self" included, as its author.
 * @param {User} user    The asker.
 * @param {string} [mode]  A key of `CONFIG.ChatMessage.modes`. In character is public, as for Foundry's own rolls. One
 *   that a module has added is not known here, so it is shown to no more than the asker and the GMs.
 */
function audienceOf(user, mode = "public") {
  if (mode === "public" || mode === "ic") return { whisper: [], blind: false };
  if (mode === "self") return { whisper: [user.id], blind: false };
  const gms = game.users.filter(({ isGM }) => isGM).map(({ id }) => id);
  return mode === "blind" ? { whisper: gms, blind: true } : { whisper: [...new Set([...gms, user.id])], blind: false };
}

/** Without a name, a token or an actor when players do not see the unit: `AnimaPrimeChatMessage#alias` does the rest. */
export function speakerOf(unit) {
  if (describeBeing(unit).isHidden) return { alias: "" };
  return unit.token ? foundry.documents.ChatMessage.getSpeaker({ token: unit.token }) : { alias: nameOf(unit) };
}

/** Writes a new card together with all it changes, and with `alongside`, changes to other documents. */
async function post(prepared, units, { user, requestId }, mode, extra, alongside = []) {
  const [unit] = units;
  const name = nameOf(unit);
  const { type, system, changes, notices } = roll(prepared, name);
  const data = {
    _id: requestId,
    type,
    author: game.user.id,
    speaker: speakerOf(unit),
    ...audienceOf(user, mode),
    sound: prepared.roll.dice.length ? CONFIG.sounds.dice : null,
    system: { ...system, ...extra, user: user.id },
  };
  const create = { action: "create", documentName: "ChatMessage", parent: null, data: [data], keepId: true };
  const writes = writesFor(changes, units);
  await applyChanges([...writes.changes, ...alongside], [...writes.others, create]);
  // The asker's page shows nothing at all of a blind card.
  if (data.blind && !user.isGM) notices.push({ key: "ANIMAPRIME.Action.Blind" });
  return { message: `ChatMessage.${requestId}`, state: system.state, notices };
}

/** Writes what changes in a card together with all it changes elsewhere. */
async function update(message, system, changes, units, notices) {
  const fields = Object.fromEntries(Object.entries(system).map(([field, value]) => [`system.${field}`, value]));
  const writes = writesFor(changes, units);
  await applyChanges([...writes.changes, { document: message, update: fields }], writes.others);
  return answerFor(message, notices);
}
