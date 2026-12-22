/**
 * What there is to choose before an action or a skill check, as plain values for whoever asks the player (`chooseOptions`,
 * see play.mjs). Pure.
 *
 * It leaves out what the player may not know: no defense, no difficulty, no total needed. A better dialog (WP-037) that
 * shows them where they are no secret must ask `hasSecretDefense` first.
 *
 * @typedef {object} Options
 * @property {string} name
 * @property {string} type     Of the item. "skill" for a skill check: difficulty and help are to be chosen, nothing else.
 * @property {number} cost     Charge dice it takes, hexed included.
 * @property {{ id: string, refusal: import("../net/action-checks.mjs").Notice|null }[]} styles  Empty when there is none
 *   to choose. A style with a refusal does not go with what is targeted.
 * @property {{ strikeDice: number, focusDice: number }|null} budget  Most dice of its own, all targets together.
 * @property {{ name: string, bonusCounts: boolean, modifier: number, damage: string|null }[]} targets
 *   `modifier` and `damage` are those of the card; the player may change them. `damage` is null where it means nothing.
 */
import { budgetOf, checkStyle } from "../net/action-checks.mjs";
import { chargeCost } from "../rules/conditions.mjs";
import { availableStyles } from "../rules/maneuver.mjs";
import { isHampering } from "../rules/sides.mjs";

/**
 * @param {{ card: import("../net/action-checks.mjs").Card, owner: import("../net/action-checks.mjs").Being,
 *           targets: import("../net/action-checks.mjs").Being[] }} action  One that `checkAction` let pass.
 * @returns {Options}
 */
export function optionsOf({ card, owner, targets }) {
  const { name, type } = card;
  const addsDice = type === "strike" || type === "achievement";
  const styles =
    type === "maneuver" ? availableStyles({ ownerType: owner.type, isBasicManeuver: card.isBasicManeuver }) : [];
  return {
    name,
    type,
    cost: chargeCost(card.cost, owner.conditions),
    styles: styles.length > 1 ? styles.map((id) => ({ id, refusal: checkStyle({ card, owner, targets }, id) })) : [],
    budget: addsDice ? budgetOf(card, owner) : null,
    targets: targets.map((target) => ({
      name: target.name,
      bonusCounts: !(type === "achievement" && isHampering(owner.side, target.side)),
      modifier: Math.max(0, card.roll?.modifier ?? 0),
      damage: type === "strike" ? card.damage : null,
    })),
  };
}

/** @param {string} name  Of the trait. @returns {Options} */
export const skillOptions = (name) => ({ name, type: "skill", cost: 0, styles: [], budget: null, targets: [] });

/**
 * What the player chose, from the fields of the form (names as in templates/dialogs/action-options.hbs).
 * @param {Options} options
 * @param {Record<string, any>} form
 * @returns {{ style?: string, targets?: object[], difficulty?: number, help?: boolean }}
 */
export function readOptions(options, form) {
  if (options.type === "skill") return { difficulty: Number(form.difficulty), help: Boolean(form.help) };
  if (options.styles.length) return { style: form.style };
  if (!options.budget) return {};
  const number = (name, i, otherwise = 0) => form[`${name}.${i}`] ?? otherwise;
  return {
    targets: options.targets.map(({ damage, modifier }, i) => ({
      strikeDice: number("strikeDice", i),
      focusDice: number("focusDice", i),
      bonusDice: number("bonusDice", i),
      modifier: number("modifier", i, modifier),
      ...(damage !== null && { weakness: Boolean(form[`weakness.${i}`]), damage: form[`damage.${i}`] ?? damage }),
    })),
  };
}
