/**
 * The queries that use a card, roll again and commit (rules-spec §4 and §9). A handler fetches, asks src/net/action-logic.mjs
 * what happens, and writes it in one go; nothing is decided here. Checks without a card: checks.mjs.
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
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { MOST_TARGETS } from "../data/roll-record.mjs";
import { distinctUnits, findActingUnit, findUnit, nameOf, unitOfCard } from "../documents/units.mjs";
import { checkUse, commitCard, mustOpen, prepareAction, prepareReroll, targetsOf } from "./action-logic.mjs";
import { describeBeing, describeCard } from "./beings.mjs";
import { applyChanges, findDocument, mayActFor, requireOwner } from "./documents.mjs";
import { withDeadline } from "./logic.mjs";
import { QueryRefusal } from "./queries.mjs";
import { armedBoostOf } from "./turn-gate.mjs";
import { writesFor } from "./writes.mjs";

/** The kinds of cards that may wait for a reroll or the commit. */
const ROLL_CARDS = ["skill", "maneuver", "strike", "achievement"];

/** Well below the time an asker waits. */
const LOAD_TIMEOUT_MS = 5_000;

/**
 * @typedef {object} Gates  What later packages know. Each is asked on the GM's client, before anything is spent.
 * @property {(unit: import("../documents/units.mjs").Unit, item: Item) => import("./action-checks.mjs").Notice|null} mayActNow
 *   Why the unit may not use this card now, or null: see turn-gate.mjs.
 * @property {(unit: import("../documents/units.mjs").Unit, item: Item) => { document: Document, update: object }[]} recordUse
 *   What to write with the action so that this use counts.
 */

/** @param {Partial<Gates>} [gates]  @returns {Record<string, Function>} handlers for `registerQueries` */
export function actionQueries({ mayActNow = () => null, recordUse = () => [] } = {}) {
  return {
    /**
     * @param {{ unit: string, item: string, style?: string, targets?: { unit: string }[], mode?: string }} data  Each
     *   target with what was chosen for it, see `readChoice` in action-checks.mjs. For `mode` see `audienceOf`. With
     *   `open: true` nothing is chosen yet: it is checked whether the card can be used, and opened if its script wants to.
     *   With `message`, an opened card, the choices are for that one, in the order of those it is aimed at.
     * @returns {Promise<ActionAnswer>}
     */
    async useAction(data, context) {
      const known = answerIfKnown(context);
      if (known) return known;
      if (data?.message !== undefined) return rollOpened(data, context);
      await loadTurnLog();
      if (needsScripting(findPlayed(data, context.user))) await loadScripting();
      // From here on without waiting: what is read now is still true when it is written.
      const { unit, item } = findPlayed(data, context.user);
      if (!item?.isAction) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
      // Somebody wrote a script while a request without one was read.
      if (needsScripting({ unit, item }) && !scripting) throw new QueryRefusal("ANIMAPRIME.Query.NotLoaded");
      const { targets, choices } = findTargets(data.targets, context.user);
      refuseIf(mayActNow(unit, item));

      const armed = armedBoostOf(unit);
      const card = { card: context.requestId, unit, item: item.uuid };
      const followed = turnLog.followCard({ ...card, isNew: true, roll: rollDice });
      const { scripts, fighters, boost = null } = scriptsOf(item, unit, armed, followed);
      const action = {
        card: describeCard(item),
        owner: describeBeing(unit),
        targets: targets.map(describeBeing),
        scripts,
      };
      const units = [unit, ...targets, ...fighters];
      // Once it is paid, a boost waits for the next action.
      const extra = item.type === "boost" ? { state: "pending" } : { boost };
      const alongside = (result) => [
        ...recordUse(unit, item),
        ...(scripting?.boostsAfter(result, armed, { unit, item, id: context.requestId }) ?? []),
      ];
      if (data.open === true) {
        refuseIf(checkUse(action));
        if (!mustOpen(action)) return { message: null, state: null, notices: [] };
        return post(scripting.openCard(action), units, context, data.mode, extra, alongside, followed);
      }
      const prepared = prepareAction({ ...action, choices: { style: data.style, targets: choices } });
      const rolled = roll(prepared, nameOf(unit), followed.dice);
      return post(rolled, units, context, data.mode, extra, alongside, followed);
    },

    /**
     * @param {{ message: string, rerolls: number }} data  How often the card had been rerolled when the player asked.
     * @returns {Promise<ActionAnswer>}
     */
    async rerollCard(data, { user }) {
      const { message, waiting, units, followed } = await readCard(data, user);
      // Asked for before, by this request or by somebody else who saw the same roll.
      if (waiting.system.rerolls > data.rerolls) return answerFor(message);
      requirePending(waiting, data.rerolls);
      const again = (purpose) => followed.dice(`again ${data.rerolls + 1} ${purpose}`);
      return update(message, roll(prepareReroll(waiting), waiting.system.name, again), units, followed);
    },

    /**
     * @param {{ message: string, rerolls: number }} data  As for `rerollCard`: nobody commits a roll they have not seen.
     * @returns {Promise<ActionAnswer>}
     */
    async commitCard(data, { user }) {
      const { message, waiting, units, followed } = await readCard(data, user);
      if (waiting.system.state === "committed") return answerFor(message);
      requirePending(waiting, data.rerolls);
      return update(message, commitCard(waiting), units, followed);
    },
  };
}

/**
 * Rolls a card that was opened, with what its player has chosen. Its turn, its charge and its use are done with: a player
 * who has paid may roll, like one who has rolled may commit.
 */
async function rollOpened(data, { user }) {
  const { message, waiting, units, item, followed } = await readCard(data, user);
  // Asked for before, by this request or in another window.
  if (waiting.system.state !== "choosing") return answerFor(message);
  if (!item) throw new QueryRefusal("ANIMAPRIME.Refusal.CardGone");
  const targets = Array.isArray(data.targets) ? data.targets : [];
  const chosen = { card: describeCard(item), choices: { style: data.style, targets } };
  const rolled = roll(scripting.prepareChosen(waiting, chosen), waiting.system.name, followed.dice);
  return update(message, rolled, units, followed);
}

/* -------------------------------------------- */
/*  Reading the request                         */
/* -------------------------------------------- */

/** @param {import("./action-checks.mjs").Notice|import("./action-logic.mjs").Refused|null} no */
function refuseIf(no) {
  if (!no) return;
  const { refused, forGM } = no.key ? { refused: no } : no;
  if (!refused) return;
  tellGM(forGM);
  throw new QueryRefusal(refused.key, refused.data);
}

/** On this client only. Names and reasons in it may be secret, so none of it goes into an answer or a card. */
function tellGM(notices = []) {
  const say = (key, data) => game.i18n.localize(key, data);
  for (const { key, data } of notices) {
    const words = data.reason ? { ...data, reason: say(data.reason) } : data;
    ui.notifications.warn(say(key, words), { permanent: true });
  }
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

/* ---- Scripts ---- */

/** scripted-action.mjs, once it is there. A second copy of this file loads the same one again, which costs nothing. */
let scripting = null;

/** turn-log.mjs, in the same way. */
let turnLog = null;

async function load(loading, what) {
  try {
    return await withDeadline(loading, LOAD_TIMEOUT_MS, new Error("Loading took too long"));
  } catch (error) {
    console.error(`${SYSTEM_ID} | Could not load ${what}.`, error);
    throw new QueryRefusal("ANIMAPRIME.Query.NotLoaded");
  }
}

/** What runs scripts is a file of its own, which only the GM's client loads, and only when a script is to run. */
async function loadScripting() {
  scripting ??= await load(import("./scripted-action.mjs"), "what runs scripts");
}

/** What a card did in a turn that may be cancelled is written down with it, or the card is not used. */
async function loadTurnLog() {
  turnLog ??= await load(import("./turn-log.mjs"), "what a turn is cancelled with");
}

/** Whether scripting is needed to use this card: what arms a boost, and what it adds, is there too. */
const needsScripting = ({ unit, item }) =>
  Boolean(item?.system.hasScripts || item?.type === "boost" || armedBoostOf(unit));

/** What the scripts of an action need, see `gatherScripts` in boosts.mjs. Without scripting there are none. */
const scriptsOf = (item, unit, boost, { dice }) =>
  scripting?.gatherScripts({ item, unit, boost, roll: dice("script"), describe: describeBeing }) ?? NO_SCRIPTS;
const NO_SCRIPTS = { scripts: null, fighters: [] };

/* ---- Cards in the chat ---- */

/** Players own the messages they create, so only a GM's message is a card (ADR-0008). */
const isCard = (message) => Boolean(message.author?.isGM && message.type !== "base" && message.system?.unit);

/** Nobody decides about a roll they are not shown: of a blind one, that leaves the GM. */
const maySee = (user, { whisper }) => user.isGM || !whisper.length || whisper.includes(user.id);

/** Who has opened a blind card has yet to choose for it. */
const mayChoose = (user, { system }) => system.state === "choosing" && system.user === user.id;

/** A card that waits, for whoever may act for its unit. When that is gone, only a GM can still end it. */
function findCard(data, user) {
  const message = findDocument(data?.message, "ChatMessage");
  if (!isCard(message) || !ROLL_CARDS.includes(message.type) || !(maySee(user, message) || mayChoose(user, message)))
    throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  const { type } = message;
  const system = message.system.toObject();
  const unit = unitOfCard(system);
  if (!(unit ? mayActFor(user, unit.actor) : user.isGM)) throw new QueryRefusal("ANIMAPRIME.Query.NotOwner");

  const targets = targetsOf(type, system).map(unitOfCard);
  const aimed = (system.aimed ?? []).map(unitOfCard);
  const item = type === "skill" ? null : itemOf(system);
  const isScripted = Boolean(system.scripted) || system.state === "choosing";
  const followed = turnLog.followCard({ card: message.id, unit, item: system.item, roll: rollDice });
  const { scripts, fighters } = isScripted && unit && item ? scriptsOf(item, unit, system.boost, followed) : NO_SCRIPTS;
  const describe = (one) => one && describeBeing(one);
  return {
    message,
    isScripted,
    item,
    followed,
    waiting: {
      type,
      system,
      owner: describe(unit),
      targets: targets.map(describe),
      aimed: aimed.map(describe),
      scripts,
    },
    units: [unit, ...targets, ...aimed, ...fighters].filter(Boolean),
  };
}

/** `findCard`, with what runs scripts loaded when the card has a script. What was read before the wait is read again. */
async function readCard(data, user) {
  await loadTurnLog();
  const found = findCard(data, user);
  if (!found.isScripted || scripting) return found;
  await loadScripting();
  return findCard(data, user);
}

/** The item a card was made with, or null when it is gone. */
function itemOf({ item }) {
  try {
    return foundry.utils.fromUuidSync(item);
  } catch {
    return null;
  }
}

function requirePending({ system }, rerolls) {
  if (system.state !== "pending") throw new QueryRefusal("ANIMAPRIME.Refusal.NotPending");
  if (system.rerolls !== rerolls) throw new QueryRefusal("ANIMAPRIME.Refusal.RolledAgain");
}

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

const apply = (changes, others, followed) =>
  applyChanges([...changes, ...(followed?.log(changes, others) ?? [])], others);

/** @returns {ActionAnswer} */
const answerFor = (message, notices = []) => ({ message: message.uuid, state: message.system.state, notices });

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

/**
 * Writes a new card together with all it changes, and with what `alongside` answers, changes to other documents. What is
 * `followed` is written down for the turn, see turn-log.mjs.
 */
export async function post(result, units, { user, requestId }, mode, extra, alongside = () => [], followed = null) {
  refuseIf(result);
  const [unit] = units;
  const { type, system, changes, notices, forGM, isRolled } = result;
  const data = {
    _id: requestId,
    type,
    author: game.user.id,
    speaker: speakerOf(unit),
    ...audienceOf(user, mode),
    sound: isRolled ? CONFIG.sounds.dice : null,
    system: { ...system, ...extra, user: user.id },
  };
  const create = { action: "create", documentName: "ChatMessage", parent: null, data: [data], keepId: true };
  const writes = writesFor(changes, units);
  await apply([...writes.changes, ...alongside(result)], [...writes.others, create], followed);
  tellGM(forGM);
  // The asker's page shows nothing at all of a blind card.
  if (data.blind && !user.isGM) notices.push({ key: "ANIMAPRIME.Action.Blind" });
  return { message: `ChatMessage.${requestId}`, state: data.system.state, notices };
}

/** Writes what changes in a card together with all it changes elsewhere. */
async function update(message, result, units, followed) {
  const { system, changes, notices, forGM } = result;
  const fields = Object.fromEntries(Object.entries(system).map(([field, value]) => [`system.${field}`, value]));
  const writes = writesFor(changes, units);
  const all = [...writes.changes, ...(scripting?.boostsAfter(result) ?? []), { document: message, update: fields }];
  await apply(all, writes.others, followed);
  tellGM(forGM);
  return answerFor(message, notices);
}
