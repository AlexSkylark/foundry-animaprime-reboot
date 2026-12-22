/**
 * The queries that use a card, check a skill, roll again and commit (rules-spec §4 and §9). A handler fetches, asks
 * src/net/action-logic.mjs what happens, and writes it in one go; nothing is decided here.
 *
 * All four are safe to repeat, also when this client has forgotten the request: a new card has the id of the request, and
 * a waiting card says itself how far it has come.
 *
 * @typedef {object} ActionAnswer
 * @property {string} message  Uuid of the card.
 * @property {"pending"|"committed"|"cancelled"} state
 * @property {import("./action-checks.mjs").Notice[]} notices  What the asker should be told.
 */
import { MOST_TARGETS } from "../data/roll-record.mjs";
import { distinctUnits, findActingUnit, findUnit } from "../documents/units.mjs";
import { commitCard, prepareAction, prepareReroll, prepareSkillCheck, targetsOf } from "./action-logic.mjs";
import { describeBeing, describeCard, writesFor } from "./beings.mjs";
import { applyChanges, findDocument, mayActFor, requireOwner } from "./documents.mjs";
import { QueryRefusal } from "./queries.mjs";

/** The kinds of cards that may wait for a reroll or the commit. */
const ROLL_CARDS = ["skill", "maneuver", "strike", "achievement"];

/**
 * @typedef {object} Gates  What later packages know. Each is asked on the GM's client, before anything is spent.
 * @property {(unit: import("../documents/units.mjs").Unit, item: Item) => import("./action-checks.mjs").Notice|null} mayActNow
 *   Why the unit may not use this card now, or null: its turn (WP-016), an armed boost that does not fit (WP-019), and
 *   how often the card was used (`useLimit`, WP-016).
 * @property {(unit: import("../documents/units.mjs").Unit) => { item: string, name: string }|null} armedBoost
 *   The boost the unit plays its next action with (WP-019).
 */

/** @param {Partial<Gates>} [gates]  @returns {Record<string, Function>} handlers for `registerQueries` */
export function actionQueries({ mayActNow = () => null, armedBoost = () => null } = {}) {
  return {
    /**
     * @param {{ unit: string, item: string, style?: string, targets?: { unit: string }[] }} data  Each target with what
     *   was chosen for it, see `readChoice` in action-logic.mjs.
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
      return post(prepared, [unit, ...targets], context, { boost: armedBoost(unit) });
    },

    /**
     * @param {{ unit: string, item: string|null, difficulty: number, help: boolean }} data  `item` null without a trait.
     * @returns {Promise<ActionAnswer>}
     */
    async checkSkill(data, context) {
      const known = answerIfKnown(context);
      if (known) return known;
      const { unit, item } = findPlayed(data, context.user);
      if (item && item.type !== "skill") throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
      const skill = item && { uuid: item.uuid, name: item.name, img: item.img, rating: item.system.rating };
      const { difficulty, help } = data;
      return post(prepareSkillCheck({ owner: describeBeing(unit), skill, difficulty, help }), [unit], context);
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
 * The beings aimed at, each once, with what was chosen for each. Of two tokens of one being the first counts.
 * A player aims at nothing that is hidden: not even that it is there may be told.
 */
function findTargets(asked = [], user) {
  if (!Array.isArray(asked)) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  if (asked.length > MOST_TARGETS) throw new QueryRefusal("ANIMAPRIME.Target.tooMany", { most: MOST_TARGETS });
  const found = asked.map((choice) => {
    const unit = findUnit(choice?.unit);
    if (!unit || (unit.token.hidden && !user.isGM)) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
    return { unit, choice };
  });
  const targets = distinctUnits(found.map(({ unit }) => unit));
  return { targets, choices: targets.map((target) => found.find(({ unit }) => unit === target).choice) };
}

/** Players own the messages they create, so only a GM's message is a card (ADR-0008). */
const isCard = (message) => Boolean(message.author?.isGM && message.type !== "base" && message.system?.unit);

/** A card that waits, for whoever may act for its unit. When that is gone, only a GM can still end it. */
function findCard(data, user) {
  const message = findDocument(data?.message, "ChatMessage");
  if (!isCard(message) || !ROLL_CARDS.includes(message.type)) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  const { type } = message;
  const system = message.system.toObject();
  const unit = findActingUnit(system.unit);
  if (!(unit ? mayActFor(user, unit.actor) : user.isGM)) throw new QueryRefusal("ANIMAPRIME.Query.NotOwner");

  const targets = targetsOf(type, system).map((target) => findUnit(target.unit));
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

const rollDice = (count) => {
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

/** Writes a new card together with all it changes. */
async function post(prepared, units, { user, requestId }, extra) {
  const [{ token, actor }] = units;
  const name = token?.name ?? actor.name;
  const { type, system, changes, notices } = roll(prepared, name);
  const { ChatMessage } = foundry.documents;
  const data = {
    _id: requestId,
    type,
    author: game.user.id,
    speaker: token ? ChatMessage.getSpeaker({ token }) : { alias: name },
    sound: ROLL_CARDS.includes(type) ? CONFIG.sounds.dice : null,
    system: { ...system, ...extra, user: user.id },
  };
  const create = { action: "create", documentName: "ChatMessage", parent: null, data: [data], keepId: true };
  const writes = writesFor(changes, units);
  await applyChanges(writes.changes, [...writes.others, create]);
  return { message: `ChatMessage.${requestId}`, state: system.state, notices };
}

/** Writes what changes in a card together with all it changes elsewhere. */
async function update(message, system, changes, units, notices) {
  const fields = Object.fromEntries(Object.entries(system).map(([field, value]) => [`system.${field}`, value]));
  const writes = writesFor(changes, units);
  await applyChanges([...writes.changes, { document: message, update: fields }], writes.others);
  return answerFor(message, notices);
}
