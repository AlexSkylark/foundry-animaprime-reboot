/**
 * Choosing for a card whose script did something before the roll. Its charge is paid and it waits in the chat, so nothing
 * here can lose it: whatever goes wrong, its button asks again. Loaded with the dialog, when somebody needs it.
 */
import { nameOnCard, unitOfCard } from "../documents/units.mjs";
import { checkChoices } from "../net/action-checks.mjs";
import { describeBeing, describeCard } from "../net/beings.mjs";
import { isToAsk, optionsOf } from "./action-options.mjs";
import { goOnWith, requestWithChoices } from "./asking.mjs";
import { chooseOptions } from "./options-dialog.mjs";
import { request, tell } from "./request.mjs";
import { latestOf, readerOf } from "./target-reader.mjs";

const warn = (why, data) => tell("warn", { key: `ANIMAPRIME.Refusal.${why}`, data });

/** Why nobody can choose for a card any more, or null. */
function lossOf(system) {
  if (!unitOfCard(system)) return "OwnerGone";
  return foundry.utils.fromUuidSync(system.item) ? null : "CardGone";
}

/**
 * Says that a card was paid and is still there, unless it was rolled after all, or cannot be any more.
 * @param {string} uuid
 * @param {boolean} isRefused  Then the user has been told why.
 */
function sayItWaits(uuid, isRefused) {
  const message = foundry.utils.fromUuidSync(uuid);
  if (message && message.system.state !== "choosing") return null;
  const loss = message && lossOf(message.system);
  if (loss) return isRefused ? null : warn(loss);
  // A blind one is for the GM to finish.
  return tell("info", { key: `ANIMAPRIME.Action.${message?.visible === false ? "Blind" : "Waits"}` });
}

/** What its script and the boost gave the roll, for those who are left. A maneuver has one amount, whomever it is aimed at. */
function givenBy(uuid, targets) {
  const { type, system } = foundry.utils.fromUuidSync(uuid) ?? {};
  if (!system?.given || type === "maneuver") return system?.given ?? null;
  const ofThoseLeft = ([id, amounts]) => [id, amounts.filter((_amount, i) => targets[i])];
  return Object.fromEntries(Object.entries(system.given).map(ofThoseLeft));
}

/**
 * Lets the user choose, and has the card rolled. Closing the dialog leaves it waiting.
 * @param {object} card
 * @param {string} card.uuid  Of the message.
 * @param {Item} card.item
 * @param {import("../documents/units.mjs").Unit} card.unit
 * @param {(import("../documents/units.mjs").Unit|null)[]} card.targets  In the order of the card; null who is gone.
 * @param {{ name: string, isUnknown: boolean }[]} [card.known]  What the card tells this user of each target. Who had no
 *   name on it stays unknown, whatever is seen of it by now (rules-spec §4).
 * @param {{ style?: string, targets?: object[] }} [card.choices]  Instead of asking; `targets` in the order of the card.
 * @returns {Promise<import("./request.mjs").ActionAnswer|null>} null when nothing came of it; the user knows why
 */
export async function rollOpened({ uuid, item, unit, targets, known = [], choices }) {
  // What the GM changed for this use went into the card with it. It may be here a moment later than the answer.
  const once = foundry.utils.fromUuidSync(uuid)?.system.once ?? {};
  // Who is gone while the dialog is open keeps its place in it; the GM's client leaves it out.
  const left = targets.filter(Boolean);
  const seen = (target) => {
    const being = describeBeing(latestOf(target));
    const { name, isUnknown } = known[targets.indexOf(target)] ?? being;
    return { ...being, name, isHidden: being.isHidden || Boolean(isUnknown) };
  };
  const describe = () => ({
    // The charge is paid.
    card: { ...describeCard(item, once), cost: 0, isPaid: true },
    owner: describeBeing(latestOf(unit)),
    targets: left.map(seen),
  });
  if (!describe().card.roll) return warn("BadRoll", { name: item.name });
  const look = () => optionsOf(describe(), { ...readerOf(left), isPaid: true, given: givenBy(uuid, targets) });
  // The pools may have changed while the dialog was open.
  const checkNow = (some) =>
    // Of a style only what the dialog may say: the rest is for the GM's client.
    some.style ? look().styles.find(({ id }) => id === some.style)?.refusal : checkChoices(describe(), some);
  const chosen = choices ?? (isToAsk(look()) ? await chooseOptions(look, checkNow) : {});
  if (!chosen) return sayItWaits(uuid, false);
  // Who chose by hand saw only those that are left.
  const forAll = choices ? choices.targets : targets.map((target) => chosen.targets?.[left.indexOf(target)]);
  const answer = await requestWithChoices("useAction", { message: uuid, style: chosen.style, targets: forAll });
  return answer ? goOnWith(answer) : sayItWaits(uuid, true);
}

/**
 * Goes on with a card in the chat, after a reload or a closed dialog. For a GM this ends one whose unit or item is gone.
 * @param {ChatMessage} message
 * @param {{ choices?: object }} [options]  As for `rollOpened`.
 */
export async function finishCard({ uuid, system }, { choices } = {}) {
  if (system.state !== "choosing") return warn("NotPending");
  const loss = lossOf(system);
  if (loss) {
    warn(loss);
    return game.user.isGM ? request("commitCard", { message: uuid, rerolls: system.rerolls }) : null;
  }
  const targets = system.aimed.map(unitOfCard);
  const known = system.aimed.map((being, i) => ({
    name: nameOnCard(being),
    isUnknown: !being.name && !targets[i]?.actor.isOwner,
  }));
  const item = foundry.utils.fromUuidSync(system.item);
  return rollOpened({ uuid, item, unit: unitOfCard(system), targets, known, choices });
}
