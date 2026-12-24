/**
 * What can be said against an action, before the player has chosen anything and after, and what there is to choose from.
 * The player's client asks around its dialog, the GM's client before it rolls (action-logic.mjs).
 *
 * Pure.
 *
 * @typedef {object} Being      A unit or goal as plain values. src/net/beings.mjs makes them.
 * @property {string} id        One for each being: two tokens of a linked actor have the same.
 * @property {string} unit      The uuid it is named by in the card.
 * @property {string|null} [actor]  The world actor it is, which finds it when its token is gone; null for a copy.
 * @property {string} name
 * @property {boolean} [isHidden]  Players do not see it, so its card must not name it.
 * @property {boolean} [isPlayers]  A player owns it.
 * @property {string} type      Actor type: what the being has.
 * @property {"friendly"|"hostile"} side
 * @property {string} role      What it counts as, see `roleOf`.
 * @property {boolean} [isFallen]  Knocked out.
 * @property {Record<string, any>} pools  Every number an action may change, by field name, as stored: `strikeDice`,
 *   `chargeDice`, `actionDice`, `wounds`, `counter`, `progressDice`, `completed`… Only those the being has.
 * @property {Record<string, true|number>} conditions  From `conditionsOf`.
 * @property {{ statuses: Set<string>, lasts?: unknown }[]} [sources]  What gives it conditions, for `lastingOf`.
 * @property {number} [maxWounds]
 * @property {number} [maxFocus]
 * @property {number} [defense]     Its own, without conditions.
 * @property {number} [powerScale]
 * @property {{ name: string, rating: number }[]} [resistances]
 * @property {number} [difficulty]  Of a goal.
 * @property {boolean} [repeatable]
 *
 * @typedef {object} Card       An action card as plain values.
 * @property {string} uuid
 * @property {string} name
 * @property {string} img
 * @property {string} type
 * @property {number} cost
 * @property {{ dice: number, modifier: number }|null} [roll]  null when the text on the card is no roll.
 * @property {number} [strikeDiceLimit]
 * @property {number} [maxTargets]
 * @property {string} [damage]
 * @property {Record<number, number>} [gain]
 * @property {boolean} [isBasicManeuver]
 * @property {boolean} [isPaid]  It waits in the chat with its charge paid, and takes no new target.
 * @property {boolean} [raisesFallen]  It may be aimed at the knocked out.
 * @property {"any"|"friendly"|"hostile"} [targetSide]  Of those that can have another target than a goal.
 *
 * @typedef {{ key: string, data?: Record<string, string|number|Notice> }} Notice  A text to show, not localized. One for the GM
 *   may have others in it, see `tellGM`.
 */
import { MOST_TARGETS } from "../data/roll-record.mjs";
import { chargeCost } from "../rules/conditions.mjs";
import { isBarredByFallen } from "../rules/fallen.mjs";
import { STYLE_TARGETS, availableStyles } from "../rules/maneuver.mjs";
import { diceBudget, isWithinBudget } from "../rules/strike.mjs";
import {
  hasCompletedGoal,
  isOnWrongSide,
  validateAchievementTargets,
  validateStrikeTargets,
  validateStyleTargets,
} from "../rules/targets.mjs";

const REFUSAL = "ANIMAPRIME.Refusal.";
const TARGET = "ANIMAPRIME.Target.";
/** @returns {Notice} */
export const refusal = (key, data) => ({ key: REFUSAL + key, data });

/** A being as the target rules take it. */
export const asTarget = ({ role, pools }) => ({ role, completed: pools.completed });

/** @returns {Notice|null} */
function targetRefusal({ valid, reason }, most) {
  return valid ? null : { key: TARGET + reason, data: { most } };
}

/** @returns {Notice|null} */
const fallenRefusal = ({ raisesFallen }, targets) =>
  isBarredByFallen(targets, raisesFallen) ? { key: `${TARGET}fallen` } : null;

/** @returns {Notice|null} */
const sideRefusal = ({ targetSide }, owner, targets) =>
  isOnWrongSide(targets, owner.side, targetSide) ? { key: `${TARGET}only.${targetSide}` } : null;

/** Whether a unit may choose this style with these targets. @returns {Notice|null} */
export function checkStyle({ card, owner, targets }, style) {
  if (!availableStyles({ ownerType: owner.type, isBasicManeuver: card.isBasicManeuver }).includes(style)) {
    return refusal("Style");
  }
  const { id: ownId } = owner;
  const aimed = targets.map(({ id, ...target }) => ({ ...asTarget(target), isSelf: id === ownId }));
  const check = validateStyleTargets(aimed, style);
  // "Mark one first" would be of no use.
  if (check.reason === "none" && card.isPaid) return { key: `${TARGET}noNew` };
  // The other styles ignore whatever is targeted.
  return targetRefusal(check, 1) ?? (STYLE_TARGETS[style] ? fallenRefusal(card, targets) : null);
}

/**
 * All that can be said before the player chooses. The player's client asks it ahead of the dialog, to spare a pointless
 * one; the GM's client asks it again.
 * @param {{ card: Card, owner: Being, targets: Being[] }} action  Each target once.
 * @returns {Notice|null} why not
 */
export function checkAction({ card, owner, targets }) {
  if (owner.type === "goal") return refusal("GoalsDoNotAct");
  const cost = chargeCost(card.cost, owner.conditions);
  if (cost > owner.pools.chargeDice) return refusal("Charge", { cost, held: owner.pools.chargeDice });
  if (card.roll === null) return refusal("BadRoll", { name: card.name });
  // Whether it needs a target depends on the style.
  if (card.type === "maneuver") return null;
  return checkTargets(card, targets) ?? sideRefusal(card, owner, targets) ?? fallenRefusal(card, targets);
}

/**
 * What speaks against the targets of a card for its script, which does nothing to a completed goal or the knocked out.
 * `checkAction` has said the same of all but maneuvers.
 * @returns {Notice|null}
 */
export const checkAimed = ({ card, owner, targets }) =>
  checkTargets({ ...card, type: "" }, targets) ?? sideRefusal(card, owner, targets) ?? fallenRefusal(card, targets);

/** @returns {Notice|null} */
function checkTargets(card, targets) {
  const aimed = targets.map(asTarget);
  if (card.type === "strike") {
    const most = Math.min(card.maxTargets, MOST_TARGETS);
    return targetRefusal(validateStrikeTargets(aimed, most), most);
  }
  if (card.type === "achievement") return targetRefusal(validateAchievementTargets(aimed), 1);
  if (hasCompletedGoal(aimed)) return { key: `${TARGET}completed` };
  return targets.length > MOST_TARGETS ? { key: `${TARGET}tooMany`, data: { most: MOST_TARGETS } } : null;
}

/** What the owner may add from its pools to a strike or achievement. */
export const budgetOf = (card, { type, pools }) =>
  diceBudget({ type, strikeDice: pools.strikeDice, focusDice: pools.actionDice }, card.strikeDiceLimit);

/** Limits of what a request may ask, against nonsense; no rule of the game. */
const MOST_CHOSEN = 99;
const LONGEST_DAMAGE = 200;

/**
 * What was chosen for one target, with what the card says where nothing was chosen.
 * @returns {object|null} null when it is not what a dialog can send
 */
function readChoice(choice, card) {
  const { strikeDice = 0, focusDice = 0, bonusDice = 0, weakness = false } = choice ?? {};
  // A minus on the card counts as 0, as in the legacy system.
  const { modifier = Math.max(0, card.roll.modifier), damage = card.damage ?? "" } = choice ?? {};
  const counts = [strikeDice, focusDice, bonusDice, modifier];
  const isSound =
    counts.every((count) => Number.isInteger(count) && count >= 0) &&
    Math.max(bonusDice, modifier) <= Math.max(MOST_CHOSEN, card.roll.modifier) &&
    typeof weakness === "boolean" &&
    typeof damage === "string" &&
    damage.length <= Math.max(LONGEST_DAMAGE, card.damage?.length ?? 0);
  return isSound ? { strikeDice, focusDice, bonusDice, modifier, weakness, damage } : null;
}

/**
 * What was chosen for the targets of a strike or achievement.
 * @returns {{ refused: Notice } | { chosen: object[], paid: { strikeDice: number, focusDice: number } }}
 */
export function readChoices(choices, card, owner) {
  const chosen = choices.map((choice) => readChoice(choice, card));
  if (chosen.includes(null)) return { refused: refusal("BadChoice") };
  const budget = budgetOf(card, owner);
  if (!isWithinBudget(chosen, budget)) return { refused: refusal("Budget", budget) };
  const total = (kind) => chosen.reduce((sum, choice) => sum + choice[kind], 0);
  return { chosen, paid: { strikeDice: total("strikeDice"), focusDice: total("focusDice") } };
}

/**
 * What speaks against the choices themselves. The player's client asks it while its dialog is still open.
 * @param {{ card: Card, owner: Being, targets: Being[] }} action  One that `checkAction` let pass.
 * @param {{ style?: string, targets?: object[] }} chosen
 * @returns {Notice|null} why not
 */
export function checkChoices(action, chosen) {
  const { card, owner } = action;
  if (card.type === "maneuver") return checkStyle(action, chosen.style ?? "regular");
  if (card.type === "strike" || card.type === "achievement") {
    return readChoices(chosen.targets, card, owner).refused ?? null;
  }
  return null;
}
