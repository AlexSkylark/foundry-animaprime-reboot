/**
 * The queries about a card that waits: roll what was opened, roll again, commit (rules-spec §4 and §9). A part of its own of
 * the GM's client, which use-action.mjs loads when somebody asks for the first time.
 *
 * As there, a handler fetches, asks what happens and writes it in one go, and is safe to repeat: the card says itself how far
 * it has come.
 *
 * @typedef {import("./use-action.mjs").ActionAnswer} ActionAnswer
 */
import { fightsOf, hasFiringCards, unitOfCard } from "../documents/units.mjs";
import { targetsOf } from "./action-logic.mjs";
import { describeBeing, describeCard } from "./beings.mjs";
import { applyChanges, findDocument, mayActFor } from "./documents.mjs";
import { requireTrustedCards } from "./gm-only.mjs";
import { QueryRefusal } from "./queries.mjs";
import { followCard, freeAction } from "./turn-log.mjs";
import {
  NO_SCRIPTS,
  aftermath,
  answerFor,
  createCards,
  isCard,
  isHiddenFrom,
  loadAftermath,
  loadScripting,
  roll,
  rollDice,
  scripting,
  scriptsOf,
  tellGM,
  withAftermath,
} from "./use-action.mjs";
import { commitCard as applyWaiting, prepareChosen, prepareReroll } from "./waiting-logic.mjs";
import { writesFor } from "./writes.mjs";

export { openCard } from "./waiting-logic.mjs";

/** The kinds of cards that may wait for a reroll or the commit. */
const ROLL_CARDS = ["skill", "maneuver", "strike", "achievement"];

/**
 * @param {{ message: string, rerolls: number }} data  How often the card had been rerolled when the player asked.
 * @returns {Promise<ActionAnswer>}
 */
export async function rerollCard(data, { user }) {
  const { message, waiting, units, followed } = await readCard(data, user);
  // Asked for before, by this request or by somebody else who saw the same roll.
  if (waiting.system.rerolls > data.rerolls) return answerFor(message);
  requirePending(waiting, data.rerolls);
  const again = (purpose) => followed.dice(`again ${data.rerolls + 1} ${purpose}`);
  return update(message, roll(prepareReroll(waiting), waiting.system.name, again), units, waiting, followed);
}

/**
 * @param {{ message: string, rerolls: number, answers?: object[] }} data  As for `rerollCard`: nobody commits a roll they
 *   have not seen. `answers` as for `useAction`. Of a card that waits for its choice and has lost its unit or its item, a GM
 *   ends the wait. What it took and did stays.
 * @returns {Promise<ActionAnswer>}
 */
export async function commitCard(data, { user }) {
  const { message, waiting, units, item, followed } = await readCard(data, user);
  if (waiting.system.state === "committed") return answerFor(message);
  if (waiting.system.state === "choosing" && user.isGM && !(waiting.owner && item))
    return update(message, { system: { state: "cancelled" }, changes: [], notices: [] }, units, waiting, followed);
  requirePending(waiting, data.rerolls);
  const result = applyWaiting(waiting);
  if (result.ask) return scripting.askBack(result.ask, data, { user }, message);
  return update(message, result, units, waiting, followed);
}

/**
 * Rolls a card that was opened, with what its player has chosen. Its turn, its charge and its use are done with: a player
 * who has paid may roll, like one who has rolled may commit.
 */
export async function rollOpened(data, { user }) {
  const { message, waiting, units, item, followed } = await readCard(data, user);
  // Asked for before, by this request or in another window.
  if (waiting.system.state !== "choosing") return answerFor(message);
  // It waits beyond its turn, but not beyond its fight, nor for one that is knocked out (Q57). What ends them ends the card
  // as well, but for what a GM does by hand.
  const [unit] = units;
  if (waiting.owner && (waiting.owner.isFallen || !fightsOf(unit).length)) {
    const notices = [{ key: "ANIMAPRIME.Action.TooLate", data: { name: waiting.system.name } }];
    return update(message, { system: { state: "cancelled" }, changes: [], notices }, units, waiting, followed);
  }
  if (!item) throw new QueryRefusal("ANIMAPRIME.Refusal.CardGone");
  const targets = Array.isArray(data.targets) ? data.targets : [];
  const card = { ...describeCard(item, waiting.system.once ?? {}), isPaid: true };
  const chosen = { card, choices: { style: data.style, targets } };
  const rolled = roll(prepareChosen(waiting, chosen), waiting.system.name, followed.dice);
  // Nobody was left to roll against, so the card did nothing and its charge is back (Q58): so is the action of its turn.
  const freed = rolled.system.state === "cancelled" ? freeAction(message.id) : [];
  return update(message, rolled, units, waiting, followed, freed);
}

/* ---- Finding the card ---- */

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
  if (!(unit ? mayActFor(user, unit.actor) : user.isGM)) {
    // Nobody owns a unit that is gone. Who used the card may know why they cannot go on; the others learn nothing.
    const why = !unit && system.user === user.id ? "Refusal.OwnerGone" : "Query.NotOwner";
    throw new QueryRefusal(`ANIMAPRIME.${why}`);
  }

  // For who has yet to choose, a target that is hidden from them by now is gone (Q58), and the card tells nothing of it.
  const present = (named) => {
    const target = unitOfCard(named);
    return target && system.state === "choosing" && isHiddenFrom(user, target.token) ? null : target;
  };
  const targets = targetsOf(type, system).map(present);
  const aimed = (system.aimed ?? []).map(present);
  const item = type === "skill" ? null : itemOf(system);
  const isScripted = Boolean(system.scripted) || system.state === "choosing";
  if (isScripted && unit && item && system.state !== "committed") requireTrustedCards(unit, item, system.boost);
  // A skill check changes nothing, and is not undone.
  const owner = type === "skill" ? null : unit;
  const followed = followCard({ card: message.id, item: system.item, unit: owner, roll: rollDice });
  const { scripts, fighters } =
    isScripted && unit && item ? scriptsOf(item, unit, system.boost, data.answers, followed) : NO_SCRIPTS;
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
  const found = findCard(data, user);
  const needs = [found.isScripted && !scripting && loadScripting, hasFiringCards() && !aftermath && loadAftermath];
  if (!needs.some(Boolean)) return found;
  for (const load of needs) if (load) await load();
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

/* ---- Writing ---- */

/** Writes what changes in a card together with all it changes elsewhere, and what a cancelled turn has to take back. */
async function update(message, result, units, { owner: acting }, followed, freed = []) {
  const { system, notices, forGM = [] } = result;
  const { type, whisper, blind } = message;
  const context = {
    whisper,
    blind,
    user: message.system.user,
    cause: acting?.id ?? null,
    roll: followed.dice("fired"),
  };
  const after = withAftermath({ ...result, type }, units, (all) => scripting?.boostsAndTurnsAfter(all) ?? [], context);
  const fields = Object.fromEntries(Object.entries(system).map(([field, value]) => [`system.${field}`, value]));
  const writes = writesFor(after.changes, after.units);
  // Its own unit was knocked out: that the card waits no more is in `fields`.
  const changes = [...writes.changes.filter(({ document }) => document !== message), ...after.alongside, ...freed];
  const others = after.cards.length ? [...writes.others, createCards(after.cards)] : writes.others;
  const all = [...changes, { document: message, update: fields }];
  await applyChanges([...all, ...followed.log(others)], others);
  tellGM([...forGM, ...after.forGM]);
  return answerFor(message, notices);
}
