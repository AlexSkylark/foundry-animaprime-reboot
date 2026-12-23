/**
 * Choosing for a card whose script did something before the roll. Its charge is paid and it waits in the chat, so nothing
 * here can lose it: whatever goes wrong, its button asks again. Loaded with the dialog, when somebody needs it.
 */
import { nameOnCard, unitOfCard } from "../documents/units.mjs";
import { checkChoices } from "../net/action-checks.mjs";
import { describeBeing, describeCard } from "../net/beings.mjs";
import { isToAsk, optionsOf } from "./action-options.mjs";
import { chooseOptions } from "./options-dialog.mjs";
import { readerOf } from "./target-reader.mjs";
import { request } from "./request.mjs";

/** @returns {null} */
function tell(type, key, data) {
  ui.notifications[type](game.i18n.localize(`ANIMAPRIME.${key}`, data), { console: false });
  return null;
}

/** Says that a card was paid and is still there, unless it was rolled after all. */
function sayItWaits(uuid) {
  const message = foundry.utils.fromUuidSync(uuid);
  if (message && message.system.state !== "choosing") return null;
  // A blind one is for the GM to finish.
  return tell("info", message?.visible === false ? "Action.Blind" : "Action.Waits");
}

/**
 * Lets the user choose, and has the card rolled. Closing the dialog leaves it waiting.
 * @param {object} card
 * @param {string} card.uuid  Of the message.
 * @param {Item} card.item
 * @param {import("../documents/units.mjs").Unit} card.unit
 * @param {(import("../documents/units.mjs").Unit|null)[]} card.targets  In the order of the card; null who is gone.
 * @param {string[]} [card.names]  Of the targets, when the user may not know them by those of the units.
 * @param {{ style?: string, targets?: object[] }} [card.choices]  Instead of asking; `targets` in the order of the card.
 * @returns {Promise<import("./request.mjs").ActionAnswer|null>} null when nothing came of it; the user knows why
 */
export async function rollOpened({ uuid, item, unit, targets, names = [], choices }) {
  // Who is gone while the dialog is open keeps its place in it; the GM's client leaves it out.
  const left = targets.filter(Boolean);
  const nameOf = (target, being) => names[targets.indexOf(target)] ?? being.name;
  const describe = () => ({
    // The charge is paid.
    card: { ...describeCard(item), cost: 0 },
    owner: describeBeing(unit),
    targets: left.map(describeBeing).map((being, i) => ({ ...being, name: nameOf(left[i], being) })),
  });
  const action = describe();
  if (!action.card.roll) return tell("warn", "Refusal.BadRoll", { name: item.name });
  const options = optionsOf(action, { ...readerOf(left), isPaid: true });
  // The pools may have changed while the dialog was open.
  const checkNow = (some) => checkChoices(describe(), some);
  const chosen = choices ?? (isToAsk(options) ? await chooseOptions(options, checkNow) : {});
  if (!chosen) return sayItWaits(uuid);
  // Who chose by hand saw only those that are left.
  const forAll = choices ? choices.targets : targets.map((target) => chosen.targets?.[left.indexOf(target)]);
  const answer = await request("useAction", { message: uuid, style: chosen.style, targets: forAll });
  return answer ?? sayItWaits(uuid);
}

/**
 * Goes on with a card in the chat, after a reload or a closed dialog.
 * @param {ChatMessage} message
 * @param {{ choices?: object }} [options]  As for `rollOpened`.
 */
export async function finishCard({ uuid, system }, { choices } = {}) {
  if (system.state !== "choosing") return tell("warn", "Refusal.NotPending");
  const [unit, item] = [unitOfCard(system), foundry.utils.fromUuidSync(system.item)];
  if (!unit) return tell("warn", "Refusal.OwnerGone");
  if (!item) return tell("warn", "Refusal.CardGone");
  const { aimed } = system;
  return rollOpened({ uuid, item, unit, targets: aimed.map(unitOfCard), names: aimed.map(nameOnCard), choices });
}
