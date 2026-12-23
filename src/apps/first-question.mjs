/**
 * Whether the script of a card is certain to ask its user something before it does anything else: then no other dialog has
 * to come first. Only the GM's client runs scripts, so this looks at the first block alone and knows few numbers. Where
 * it cannot tell, it says no, and the card is confirmed as ever. A test holds it against the interpreter.
 *
 * Pure.
 */
import { chargeCost } from "../rules/conditions.mjs";

/** They have no roll: there is nothing to choose for them, and their script runs as soon as they are used. */
const WITHOUT_ROLL = ["power", "extra", "reaction"];

/** Numbers of the user that using a card does not change before its script runs, by their id in the registry. */
const OWN_POOLS = { strike: "strikeDice", threat: "threatDice", focus: "actionDice" };

/** @returns {number} NaN when it cannot be told here */
function numberOf(node, pools) {
  if (node?.type === "number") return node.number;
  if (node?.type === "stat" && node.who === "self") return pools[OWN_POOLS[node.stat]] ?? NaN;
  if (node?.type !== "pick") return NaN;
  const [left, right] = [numberOf(node.left, pools), numberOf(node.right, pools)];
  return node.operator === "larger" ? Math.max(left, right) : Math.min(left, right);
}

/**
 * @param {{ card: import("../net/action-checks.mjs").Card, owner: import("../net/action-checks.mjs").Being }} action
 *   Without an armed boost, whose script would run first.
 * @param {import("../scripting/registry.mjs").Script} script
 */
export function asksAtOnce({ card, owner }, script) {
  if (!WITHOUT_ROLL.includes(card.type)) return false;
  // Another price than the one on the card has to be seen first.
  if (chargeCost(card.cost, owner.conditions) !== card.cost) return false;
  const [first] = [...script.before, ...script.after];
  if (first?.type === "choose") {
    const { least, most, branches } = first;
    return most > 0 && (Math.max(least, 0) < Math.min(most, branches.length) || most < branches.length);
  }
  if (first?.type !== "chooseNumber") return false;
  const [least, most] = [first.least, first.most].map((node) => numberOf(node, owner.pools));
  return most > 0 && least < most;
}
