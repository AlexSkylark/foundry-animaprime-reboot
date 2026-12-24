/**
 * The queries that use a card, roll again and commit (rules-spec §4 and §9). The last two are in waiting-cards.mjs. A handler
 * fetches, asks src/net/action-logic.mjs what happens, and writes it in one go; nothing is decided here. Checks without a
 * card: checks.mjs.
 *
 * All are safe to repeat, also when this client has forgotten the request: a new card has the id of the request, and
 * a waiting card says itself how far it has come.
 *
 * A card with a script is first opened. If the script does something before the roll, that is done and paid at once, and
 * the card waits in the state "choosing"; a second request brings the choices and rolls it.
 *
 * @typedef {object} ActionAnswer
 * @property {string|null} message  Uuid of the card. null when it was only asked whether it can be used.
 * @property {"choosing"|"pending"|"committed"|"cancelled"|null} state
 * @property {import("./action-checks.mjs").Notice[]} notices  What the asker should be told.
 * @property {import("./scripted-action.mjs").Ask} [ask]  Nothing was done yet: a script wants the user to choose. Ask again
 *   with the answers so far and this one, see README.md.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { MOST_TARGETS } from "../data/roll-record.mjs";
import { changeOf } from "../documents/once.mjs";
import { distinctUnits, findActingUnit, findUnit, hasFiringCards, nameOf } from "../documents/units.mjs";
import { checkUse, mustOpen, prepareAction } from "./action-logic.mjs";
import { describeBeing, describeCard } from "./beings.mjs";
import { applyChanges, findDocument, requireOwner } from "./documents.mjs";
import { requireTrustedCards } from "./gm-only.mjs";
import { withDeadline } from "./logic.mjs";
import { QueryRefusal } from "./queries.mjs";
import { armedBoostFor } from "./turn-gate.mjs";
import { writesFor } from "./writes.mjs";

/** Well below the time an asker waits. */
const LOAD_TIMEOUT_MS = 5_000;

/**
 * @typedef {object} Gates  What later packages know. Each is asked on the GM's client, before anything is spent.
 * @property {(unit: import("../documents/units.mjs").Unit, item: Item) => import("./action-checks.mjs").Notice|null} mayActNow
 *   Why the unit may not use this card now, or null: see turn-gate.mjs.
 * @property {(unit: import("../documents/units.mjs").Unit, item: Item, card: string) => { document: Document, update: object }[]} [recordUse]
 *   What to write with the action so that this use counts, instead of what turn-log.mjs answers. `card` is the id of its
 *   card in the chat.
 */

/** @param {Partial<Gates>} [gates]  @returns {Record<string, Function>} handlers for `registerQueries` */
export function actionQueries({ mayActNow = () => null, recordUse = (...use) => turnLog.recordUse(...use) } = {}) {
  return {
    /**
     * @param {{ unit: string, item: string, style?: string, targets?: { unit: string }[], mode?: string }} data  Each
     *   target with what was chosen for it, see `readChoice` in action-checks.mjs. For `mode` see `audienceOf`. With
     *   `open: true` nothing is chosen yet: it is checked whether the card can be used, and opened if its script wants to.
     *   With `message`, an opened card, the choices are for that one, in the order of those it is aimed at. `answers` to
     *   what scripts ask, [] at first; without it a card that asks is refused.
     * @returns {Promise<ActionAnswer>}
     */
    async useAction(data, context) {
      const known = answerIfKnown(context);
      if (known) return known;
      if (data?.message !== undefined) return (await loadWaiting()).rollOpened(data, context);
      await loadTurnLog();
      if (needsScripting(findPlayed(data, context.user))) await loadScripting();
      if (hasFiringCards()) await loadAftermath();
      const waiting = data.open === true ? await loadWaiting() : null;
      // From here on without waiting: what is read now is still true when it is written.
      const { unit, item } = findPlayed(data, context.user);
      if (!item?.isAction) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
      // Somebody wrote a script while a request without one was read.
      if (needsScripting({ unit, item }) && !scripting) throw new QueryRefusal("ANIMAPRIME.Query.NotLoaded");
      const { targets, choices } = findTargets(data.targets, context.user);
      refuseIf(mayActNow(unit, item));

      const armed = armedBoostFor(unit, item);
      requireTrustedCards(unit, item, armed);
      const card = { card: context.requestId, unit, item: item.uuid };
      const followed = turnLog.followCard({ ...card, isNew: true, roll: rollDice });
      const { scripts, fighters, boost = null } = scriptsOf(item, unit, armed, data.answers, followed);
      const once = changeOf(item);
      const action = {
        card: describeCard(item, once),
        owner: describeBeing(unit),
        targets: targets.map(describeBeing),
        scripts,
      };
      const units = [unit, ...targets, ...fighters];
      // Once it is paid, a boost waits for the next action.
      const extra = { ...(item.type === "boost" ? { state: "pending" } : { boost }), ...(once && { once }) };
      const alongside = (result) => [
        ...recordUse(unit, item, context.requestId),
        ...turnLog.spendChange(item),
        ...(scripting?.boostsAndTurnsAfter(result, armed, { unit, item, id: context.requestId }) ?? []),
      ];
      if (data.open === true) {
        refuseIf(checkUse(action));
        if (!mustOpen(action)) return { message: null, state: null, notices: [] };
        const opened = waiting.openCard(action);
        if (opened.ask) return scripting.askBack(opened.ask, data, context);
        return post(opened, units, context, data.mode, extra, alongside, followed);
      }
      const prepared = prepareAction({ ...action, choices: { style: data.style, targets: choices } });
      const rolled = roll(prepared, nameOf(unit), followed.dice);
      if (rolled.ask) return scripting.askBack(rolled.ask, data, context);
      return post(rolled, units, context, data.mode, extra, alongside, followed);
    },

    rerollCard: async (data, context) => (await loadWaiting()).rerollCard(data, context),
    commitCard: async (data, context) => (await loadWaiting()).commitCard(data, context),
  };
}

/* -------------------------------------------- */
/*  Reading the request                         */
/* -------------------------------------------- */

/** @param {import("./action-checks.mjs").Notice|import("./action-logic.mjs").Refused|null} no */
export function refuseIf(no) {
  if (!no) return;
  const { refused, forGM } = no.key ? { refused: no } : no;
  if (!refused) return;
  tellGM(forGM);
  throw new QueryRefusal(refused.key, refused.data);
}

/** On this client only. Names and reasons in it may be secret, so none of it goes into an answer or a card. */
export function tellGM(notices = []) {
  const say = ({ key, data = {} }) => {
    const words = Object.entries(data).map(([name, value]) => [name, value.key ? say(value) : value]);
    return game.i18n.localize(key, Object.fromEntries(words));
  };
  for (const notice of notices) ui.notifications.warn(say(notice), { permanent: true });
}

/** The unit that acts and the item it uses, which must be its own: a card is paid by whoever has it. */
export function findPlayed(data, user) {
  const unit = findActingUnit(data?.unit);
  if (!unit) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  requireOwner(user, unit.actor);
  const item = data.item === null ? null : findDocument(data.item, "Item");
  if (item && item.parent?.uuid !== unit.id) throw new QueryRefusal("ANIMAPRIME.Refusal.NotItsCard");
  return { unit, item };
}

/** Whether nobody but a GM can aim at this token now: not even who owns it. */
export const isHiddenFrom = (user, token) => !user.isGM && Boolean(token?.hidden);

/**
 * Whether a user could have marked this token on their screen. A player sees the scenes Foundry's navigation offers
 * them, and the one a GM or a teleporter has pulled them to: there they have a token of theirs to look through.
 * `viewedScene` is what the player's own client reports, so it is not enough by itself.
 *
 * What walls, light and fog hide is known on the player's client alone and not checked, nor is the level in view.
 */
function mayAimAt(user, token) {
  if (user.isGM) return true;
  if (isHiddenFrom(user, token)) return false;
  const { parent: scene } = token;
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

/* ---- Scripts ---- */

/** scripted-action.mjs, once it is there. A second copy of this file loads the same one again, which costs nothing. */
export let scripting = null;
/** aftermath.mjs, likewise. */
export let aftermath = null;

/** What runs scripts is a file of its own, which only the GM's client loads, and only when a script is to run. */
export async function loadScripting() {
  scripting ??= await loaded(import("./scripted-action.mjs"));
}

/** So are the cards that fire by themselves, which run scripts. Only needed while `hasFiringCards`. */
export async function loadAftermath() {
  await loadScripting();
  return (aftermath ??= await loaded(import("./aftermath.mjs")));
}

/** What a card did in a turn that may be cancelled is written down with it, or the card is not used. */
let turnLog = null;
async function loadTurnLog() {
  turnLog ??= await loaded(import("./turn-log.mjs"));
}

/** What rolls a waiting card and commits it: nobody waits for a card that nobody has used. */
let waitingCards = null;
async function loadWaiting() {
  return (waitingCards ??= await loaded(import("./waiting-cards.mjs")));
}

async function loaded(loading) {
  try {
    return await withDeadline(loading, LOAD_TIMEOUT_MS, new Error("Loading took too long"));
  } catch (error) {
    console.error(`${SYSTEM_ID} | Could not load a part of the system.`, error);
    throw new QueryRefusal("ANIMAPRIME.Query.NotLoaded");
  }
}

/** Whether scripting is needed to use this card: what arms a boost, and what it adds, is there too. */
const needsScripting = ({ unit, item }) =>
  Boolean(item?.system.hasScripts || item?.type === "boost" || armedBoostFor(unit, item));

/** What the scripts of an action need, see `gatherScripts` in boosts.mjs. Without scripting there are none. */
export const scriptsOf = (item, unit, boost, answers, { dice }) =>
  scripting?.gatherScripts({ item, unit, boost, answers, roll: dice("script"), describe: describeBeing }) ?? NO_SCRIPTS;
export const NO_SCRIPTS = { scripts: null, fighters: [] };

/* ---- Cards in the chat ---- */

/** Players own the messages they create, so only a GM's message is a card (ADR-0008). */
export const isCard = (message) => Boolean(message.author?.isGM && message.type !== "base" && message.system?.unit);

/* -------------------------------------------- */
/*  Rolling and writing                         */
/* -------------------------------------------- */

export const rollDice = (count, sides = 6) => {
  const die = new foundry.dice.terms.Die({ faces: sides });
  return Array.from({ length: count }, () => die.randomFace());
};

/**
 * Rolls what was prepared, here on the GM's client, and says so when the technical limit left dice out.
 * @param {(purpose: string) => typeof rollDice} [diceFor]  Dice for one target, by its place.
 */
export function roll(prepared, name, diceFor = () => rollDice) {
  refuseIf(prepared);
  const { dice, cut, finish } = prepared.roll;
  const result = finish(dice.map((count, i) => diceFor(`target ${i}`)(count)));
  refuseIf(result);
  if (cut) ui.notifications.warn(game.i18n.localize("ANIMAPRIME.Action.DiceCut", { name, count: cut }));
  return { ...result, isRolled: dice.length > 0 };
}

/** @returns {ActionAnswer} */
export const answerFor = (message, notices = []) => ({ message: message.uuid, state: message.system.state, notices });

/** The answer to a request whose card is already there. */
export function answerIfKnown({ user, requestId }) {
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
export function audienceOf(user, mode = "public") {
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

/**
 * A card's result with that of the cards it sets off. Only wounds and a committed strike set any off.
 * @returns {ReturnType<typeof import("./aftermath.mjs").afterCard>}
 */
export function withAftermath(result, units, alongside, context) {
  const { type, system, changes } = result;
  const isStrike = type === "strike" && system.state === "committed";
  if (!(isStrike || changes.some(({ pools }) => "wounds" in pools)) || !hasFiringCards())
    return { changes, units, alongside: alongside(result), cards: [], forGM: [] };
  // Somebody made such a card while a request without one was read.
  if (!aftermath) throw new QueryRefusal("ANIMAPRIME.Query.NotLoaded");
  return aftermath.afterCard(result, units, alongside, context);
}

/**
 * Writes a new card together with all it changes, and with what `alongside` answers, changes to other documents. For
 * `followed` see turn-log.mjs.
 */
export async function post(result, units, { user, requestId }, mode, extra, alongside = () => [], followed = null) {
  refuseIf(result);
  const [unit] = units;
  const { type, system, notices, forGM = [], isRolled } = result;
  const audience = audienceOf(user, mode);
  const after = withAftermath(result, units, alongside, {
    ...{ ...audience, user: user.id, cause: unit.id, roll: followed?.dice("fired") },
  });
  const data = {
    _id: requestId,
    type,
    author: game.user.id,
    speaker: speakerOf(unit),
    ...audience,
    sound: isRolled ? CONFIG.sounds.dice : null,
    system: { ...system, ...extra, user: user.id },
  };
  const writes = writesFor(after.changes, after.units);
  const [all, others] = [
    [...writes.changes, ...after.alongside],
    // The cards it sets off come after it.
    [...writes.others, createCards([data, ...after.cards])],
  ];
  await applyChanges([...all, ...(followed?.log(others) ?? [])], others);
  tellGM([...forGM, ...after.forGM]);
  // The asker's page shows nothing at all of a blind card.
  if (data.blind && !user.isGM) notices.push({ key: "ANIMAPRIME.Action.Blind" });
  return { message: `ChatMessage.${requestId}`, state: data.system.state, notices };
}

/** What creates chat cards that have an `_id`, for `applyChanges`. They stand in the chat in this order. */
export const createCards = (data) => ({
  ...{ action: "create", documentName: "ChatMessage", parent: null, data, keepId: true },
});
