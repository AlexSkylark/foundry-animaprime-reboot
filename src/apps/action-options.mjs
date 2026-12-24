/**
 * What there is to choose before an action or a skill check, as plain values for whoever asks the player (`chooseOptions`,
 * see play.mjs). Pure.
 *
 * It leaves out what the reader may not know. Of a hostile unit a player gets the wounds suffered, the word of its threat
 * and what its power scale does to a strike (rules-spec Q46), of a hostile goal nothing: no defense, difficulty or total
 * needed (rules-spec §4 and §8). That is left out here, before anything is copied, so no window can show it by mistake.
 *
 * @typedef {object} Options
 * @property {string} name
 * @property {string} img
 * @property {string} type     Of the item. "skill" for a skill check: difficulty and help are to be chosen, nothing else.
 * @property {number} cost     Charge dice it takes, hexed included.
 * @property {boolean} [isPaid]  The charge was paid when the card was opened.
 * @property {number} dice     Rolled whatever is chosen, at each target. 0 when nothing is rolled.
 * @property {number} [diceWithHelp]  Of a skill check.
 * @property {{ id: string, refusal: import("../net/action-checks.mjs").Notice|null }[]} styles  Empty when there is none
 *   to choose. A style with a refusal does not go with what is targeted.
 * @property {{ strikeDice: number, focusDice: number }|null} budget  Most dice of its own, all targets together.
 * @property {Record<string, number>} added  Dice of the owner that are added without being chosen, by kind.
 * @property {{ dice: number, factor: number, modifier: number }[]} gifts  What scripts and an armed boost have added, for each target; one
 *   for a maneuver. `factor` is what the dice of the card are multiplied by, `modifier` how many successes come
 *   on top. None where they change nothing: a goal that is hampered goes back by the dice alone.
 * @property {TargetOptions[]} targets
 * @property {import("../net/action-checks.mjs").Notice|null} [refusal]  What speaks against the action whatever is chosen,
 *   above all against who is marked by now.
 *
 * @typedef {object} TargetOptions
 * @property {string} unit       Which one it is, to find it again when others are marked.
 * @property {string} name
 * @property {string} image      Empty when there is none to show.
 * @property {boolean} bonusCounts
 * @property {number} modifier   Of the card; the player may change it.
 * @property {string|null} damage  The same. null where it means nothing.
 * @property {boolean} isHampering
 * @property {SeenBeing|null} seen  null when the reader does not even know who it is.
 *
 * @typedef {{ kind: "goal", isHostile: boolean, progress?: number, difficulty?: number, needed?: number }
 *   | { kind: "unit", wounds: number|null, threat: string, factor?: number }
 *   | { kind: "unit", wounds: number, maxWounds: number, threatDice: number, defense: number, needed?: number,
 *       factor?: number }} SeenBeing
 *   With `threat`, a key of the readouts, it is an enemy of a player: `wounds` are those suffered, null once it is knocked
 *   out, when they would be all it can take. `needed` is the total with which it is hit or
 *   completed, only where there is one to reach. `factor`, only for a strike, is what the two power scales alone
 *   make of every success, with no part of a condition, a boost or a script in it, so it may be told to everybody.
 */
import { rollPicture } from "../config/constants.mjs";
import { budgetOf, checkStyle } from "../net/action-checks.mjs";
import { chargeCost } from "../rules/conditions.mjs";
import { availableStyles, maneuverPool } from "../rules/maneuver.mjs";
import { hasAllWounds } from "../rules/fallen.mjs";
import { threatReadout } from "../rules/readouts.mjs";
import { isHampering } from "../rules/sides.mjs";
import { skillPoolSize } from "../rules/skill.mjs";
import {
  achievementPool,
  effectiveDefense,
  powerScaleFactor,
  resolveAchievement,
  resolveStrike,
  strikePool,
} from "../rules/strike.mjs";

/** The first total that is enough, asked of the rules themselves: a roll without dice and with that many successes. */
const NO_ROLL = { pool: { rolled: [], resisted: [], guarded: [], cut: 0 }, faces: [] };
const totalToHit = (defense) =>
  [defense, defense + 1].find((modifier) => resolveStrike({ ...NO_ROLL, modifier, defense }).hit);
const totalToComplete = (difficulty) =>
  [difficulty, difficulty + 1].find((modifier) => resolveAchievement({ ...NO_ROLL, modifier, difficulty }).completed);

/** @returns {SeenBeing|null} */
function seenOf(target, { card, owner }, isKnown) {
  const { side, pools, maxWounds } = target;
  if (!target.type) return null;
  if (target.type === "goal") {
    const seen = { kind: "goal", isHostile: side === "hostile" };
    if (!isKnown) return seen;
    const { difficulty } = target;
    Object.assign(seen, { progress: pools.progressDice, difficulty });
    const isToComplete = card.type === "achievement" && !isHampering(owner.side, side);
    return isToComplete ? { ...seen, needed: totalToComplete(difficulty) } : seen;
  }
  const defense = effectiveDefense(target.defense ?? 0, target.conditions);
  const [wounds, threatDice] = [pools.wounds ?? 0, pools.threatDice ?? 0];
  const isStrike = card.type === "strike";
  const scaled = isStrike && { factor: powerScaleFactor(owner.powerScale ?? 0, target.powerScale ?? 0) };
  if (!isKnown) {
    const isFallen = target.isFallen || hasAllWounds({ wounds, maxWounds });
    return {
      kind: "unit",
      wounds: isFallen ? null : wounds,
      threat: threatReadout(threatDice, defense).key,
      ...scaled,
    };
  }
  return {
    ...{ kind: "unit", wounds, maxWounds, threatDice, defense },
    ...(isStrike && { needed: totalToHit(defense), ...scaled }),
  };
}

/** The dice the owner itself adds to every target: those its pool would hold without any of the card or the player. */
function addedBy({ card, owner, targets }) {
  const { pools, conditions } = owner;
  const { edgeDice } = pools;
  let pool = { rolled: [] };
  if (card.type === "strike") {
    pool = strikePool({ abilityDice: 0, edgeDice, empowered: conditions.empowered });
  } else if (card.type === "achievement") {
    const hampering = targets.some(({ side }) => isHampering(owner.side, side));
    pool = achievementPool({ abilityDice: 0, edgeDice, supported: conditions.supported, hampering });
  } else if (card.type === "maneuver") {
    pool = maneuverPool(0, { edgeDice, quickened: conditions.quickened, supported: conditions.supported });
  }
  const counts = {};
  for (const kind of pool.rolled) counts[kind] = (counts[kind] ?? 0) + 1;
  return counts;
}

/** What of a script the rules let into each roll. @param {import("../net/scripted-action.mjs").Given|null} given */
function giftsOf({ card: { type }, owner, targets }, given) {
  if (!given) return [];
  const { dice, abilityFactor, modifier } = given;
  if (type === "maneuver")
    return [{ dice: maneuverPool(0, { bonusDice: dice[0] }).rolled.length, factor: 1, modifier: 0 }];
  return targets.map(({ side }, i) => {
    const added = { abilityDice: 0, bonusDice: dice[i] };
    const isStrike = type === "strike";
    const hampering = !isStrike && isHampering(owner.side, side);
    const pool = isStrike ? strikePool(added) : achievementPool({ ...added, hampering });
    return { dice: pool.rolled.length, factor: isStrike ? abilityFactor[i] : 1, modifier: hampering ? 0 : modifier[i] };
  });
}

/**
 * @param {{ card: import("../net/action-checks.mjs").Card, owner: import("../net/action-checks.mjs").Being,
 *           targets: import("../net/action-checks.mjs").Being[] }} action  One that `checkAction` let pass.
 * @param {object} [reader]
 * @param {boolean} [reader.isGM]
 * @param {boolean[]} [reader.known]  For each target whether its numbers are to be read, from target-reader.mjs.
 *   What is not said is secret.
 * @param {string[]} [reader.images]  Of the targets, from target-reader.mjs.
 * @param {boolean} [reader.isPaid]   The charge is paid already.
 * @param {import("../net/scripted-action.mjs").Given|null} [reader.given]  Of an opened card, what its script and the boost
 *   gave the roll, in the order of the targets. Only what stands on the card once it is rolled is taken from it.
 * @returns {Options}
 */
export function optionsOf(action, { isGM = false, known = [], images = [], isPaid = false, given = null } = {}) {
  const { card, owner } = action;
  // Of who is hidden nothing may tell what happens to it: it counts as a friend, and nothing speaks against a style.
  const targets = action.targets.map((target) =>
    target.isHidden && !isGM ? { name: target.name, side: owner.side } : target,
  );
  const isAnyHidden = targets.some(({ type }) => !type);
  const read = { card, owner, targets };
  const { name, img = "", type } = card;
  const addsDice = type === "strike" || type === "achievement";
  const styles =
    type === "maneuver" ? availableStyles({ ownerType: owner.type, isBasicManeuver: card.isBasicManeuver }) : [];
  return {
    ...{ name, img, type, isPaid },
    cost: isPaid ? 0 : chargeCost(card.cost, owner.conditions),
    dice: card.roll?.dice ?? 0,
    styles: styles.length > 1 ? styles.map((id) => ({ id, refusal: isAnyHidden ? null : checkStyle(read, id) })) : [],
    budget: addsDice ? budgetOf(card, owner) : null,
    added: addedBy(read),
    gifts: giftsOf(read, given),
    targets: targets.map((target, i) => {
      const seen = seenOf(target, action, known[i]);
      const hampers = type === "achievement" && isHampering(owner.side, target.side);
      return {
        unit: action.targets[i].unit,
        name: target.name,
        image: seen ? (images[i] ?? "") : "",
        bonusCounts: !hampers,
        modifier: Math.max(0, card.roll?.modifier ?? 0),
        damage: type === "strike" ? card.damage : null,
        isHampering: hampers,
        seen,
      };
    }),
  };
}

/**
 * Whether the dialog is to be opened. Not for a maneuver without styles, which is rolled at once, nor for a card whose
 * script asks at once: until that is answered nothing is spent. All else is at least confirmed.
 * @param {Options} options
 * @param {boolean} [scriptAsks]  See `asksAtOnce` in first-question.mjs.
 */
export const isToAsk = ({ type, styles }, scriptAsks = false) =>
  type === "maneuver" ? styles.length > 0 : !scriptAsks;

/**
 * @param {string} name  Of the trait.
 * @param {{ img?: string, rating?: number|null }} [trait]  Without a rating, the check of the untrained.
 * @returns {Options}
 */
export const skillOptions = (name, { img = "", rating = null } = {}) => ({
  ...{ name, img: rollPicture("skill", img), type: "skill", cost: 0, isPaid: false },
  ...{ dice: skillPoolSize({ rating }), diceWithHelp: skillPoolSize({ rating, help: true }) },
  ...{ styles: [], budget: null, added: {}, gifts: [], targets: [] },
});

const DICE_FIELDS = ["strikeDice", "focusDice", "bonusDice", "modifier"];

/**
 * What the player chose, from the fields of the dialog (named `strikeDice.0` for the first target, see options-view.mjs).
 * @param {Options} options
 * @param {Record<string, any>} form  All fields of `firstChoices`, with what the player made of them.
 * @returns {{ style?: string, targets?: object[], difficulty?: number, help?: boolean }}
 */
export function readOptions(options, form) {
  if (options.type === "skill") return { difficulty: Number(form.difficulty), help: Boolean(form.help) };
  if (options.styles.length) return { style: form.styleId };
  if (!options.budget) return {};
  const fields = ({ damage }) => [...DICE_FIELDS, ...(damage === null ? [] : ["weakness", "damage"])];
  return {
    targets: options.targets.map((target, i) =>
      Object.fromEntries(fields(target).map((field) => [field, form[`${field}.${i}`]])),
    ),
  };
}
