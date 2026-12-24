/**
 * The dialog before an action as plain values: what its templates (templates/dialogs) draw, and what its buttons do to the
 * choices. No Foundry and no DOM in here; words come through `say(key, data)`.
 *
 * The choices are one flat record by name of the field, as `readOptions` takes them: `strikeDice.0`, `styleId`, `help`…
 * The window is a form, and a field hides the property of the form that has its name: one named `style` would keep Foundry
 * from placing and closing the window.
 *
 * @typedef {import("./action-options.mjs").Options} Options
 * @typedef {Record<string, any>} Choices
 */
import { STYLE_TARGETS } from "../rules/maneuver.mjs";
import { SKILL_DIFFICULTIES } from "../rules/skill.mjs";
import { counted, listed, stepper, sufferedText } from "./components.mjs";
import { footOf } from "./question-foot.mjs";

const KEY = "ANIMAPRIME.Dialog.";
/** What a player may add of these at one target. No rule: the GM's client refuses more, against nonsense. */
const MOST_OF_ANY = 99;

/** The numbers of a target in the order they are shown, with their signs (G2). */
const COUNTERS = { strikeDice: "strike", focusDice: "focus", bonusDice: "bonus", modifier: "" };

/** @param {Options} options  @returns {Choices} what is chosen before the player touches anything */
export function firstChoices({ type, styles, budget, targets }) {
  if (type === "skill") return { difficulty: SKILL_DIFFICULTIES.regular, help: false };
  if (styles.length) return { styleId: styles.find(({ refusal }) => !refusal)?.id };
  if (!budget) return {};
  const ofTarget = ({ modifier, damage }) => ({
    // Who had no focus dice does not get to see them. Who had some goes on seeing them, to take back what was chosen.
    ...{ strikeDice: 0, ...(budget.focusDice > 0 && { focusDice: 0 }), bonusDice: 0, modifier },
    ...(damage !== null && { damage, weakness: false }),
  });
  const named = (target, i) => Object.entries(ofTarget(target)).map(([field, value]) => [`${field}.${i}`, value]);
  return Object.fromEntries(targets.flatMap(named));
}

/**
 * What was chosen, when other targets are marked by now: what is for one goes with it, or is forgotten with it.
 * @param {Choices} chosen
 * @param {{ unit: string }[]} before  The targets it was chosen for.
 * @param {{ unit: string }[]} now
 * @returns {Choices}
 */
export function movedChoices(chosen, before, now) {
  const moved = Object.entries(chosen).map(([id, value]) => {
    const [field, i] = id.split(".");
    if (i === undefined) return [id, value];
    const at = now.findIndex(({ unit }) => unit === before[i].unit);
    return at < 0 ? null : [`${field}.${at}`, value];
  });
  return Object.fromEntries(moved.filter(Boolean));
}

/** Dice of a kind that are still free: all targets share them. */
const freeOf = ({ budget, targets }, choices, field) =>
  budget[field] - targets.reduce((sum, _, i) => sum + (choices[`${field}.${i}`] ?? 0), 0);

/** How far up a number may go now. */
function mostOf(options, choices, field, i) {
  if (options.budget[field] !== undefined) return choices[`${field}.${i}`] + freeOf(options, choices, field);
  return Math.max(MOST_OF_ANY, options.targets[i].modifier);
}

/**
 * After a − or +.
 * @param {string} name  Of the button: `step.strikeDice.0.1`.
 * @returns {Choices} what changes
 */
export function stepChoice(options, choices, name) {
  const [, field, i, by] = name.split(".");
  const id = `${field}.${i}`;
  // With fewer dice free than are chosen, the most is below 0.
  return { [id]: Math.max(0, Math.min(mostOf(options, choices, field, i), choices[id] + Number(by))) };
}

function counters(options, choices, target, i, say) {
  return Object.entries(COUNTERS)
    .filter(([field]) => (field === "bonusDice" ? target.bonusCounts : `${field}.${i}` in choices))
    .map(([field, sign]) => {
      const id = `${field}.${i}`;
      const value = choices[id];
      const name = say(`${KEY}Counter.${field}`);
      const of = options.targets.length > 1 ? say(`${KEY}Of`, { name, target: target.name }) : name;
      const steps = {
        action: "step",
        of,
        id,
        isLeast: value <= 0,
        isMost: value >= mostOf(options, choices, field, i),
      };
      return { sign, name, value, label: say(`${KEY}Count`, { name: of, count: value }), ...stepper(say, steps) };
    });
}

/** What the reader knows of a target, as short phrases. */
function factsOf({ seen, isHampering }, say) {
  if (!seen) return [];
  const hampers = isHampering ? [say(`${KEY}Hampering`)] : [];
  if (seen.kind === "goal") {
    const { isHostile, progress, difficulty } = seen;
    const whose = say(`${KEY}Goal.${isHostile ? "hostile" : "friendly"}`);
    return [whose, ...(difficulty === undefined ? [] : [`${progress} / ${difficulty}`]), ...hampers];
  }
  if (seen.threat !== undefined) {
    const { wounds } = seen;
    return [
      sufferedText({ wounds, isFallen: wounds === null }, say),
      say(`ANIMAPRIME.Component.Threat.${seen.threat}`),
    ];
  }
  const { wounds, maxWounds, threatDice, defense } = seen;
  return [
    say(`${KEY}Wounds`, { wounds, max: maxWounds }),
    say(`${KEY}Threat`, { count: threatDice }),
    say(`${KEY}Defense`, { defense }),
  ];
}

/** The total that is enough, where the reader may know it, and what power scale makes of each success, which all may. */
function needOf({ seen }, say) {
  const { kind, needed, factor = 1 } = seen ?? {};
  const times = factor > 1 ? `×${factor}` : `÷${1 / factor}`;
  return [
    needed === undefined ? "" : counted(KEY + (kind === "goal" ? "ToComplete" : "ToHit"), needed, say),
    factor === 1 ? "" : say(`${KEY}Scale`, { times }),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** What is added without being chosen. */
function addedText({ type, added, gifts, targets }, choices, say) {
  const parts = Object.entries(added).map(([kind, count]) => counted(`${KEY}Adds.${kind}`, count, say));
  if (type === "strike") parts.unshift(say(`${KEY}Adds.threat.${targets.length > 1 ? "other" : "one"}`));
  if (type === "achievement" && !targets[0]?.isHampering) parts.unshift(say(`${KEY}Adds.progress`));
  const given = gifts.map(({ dice, factor, modifier }, i) => {
    // No more can be taken than are added by hand.
    const extra = Math.max(modifier, -(choices[`modifier.${i}`] ?? 0));
    return [
      ...(dice ? [counted(`${KEY}Adds.given`, dice, say)] : []),
      ...(extra ? [counted(`${KEY}Adds.${extra > 0 ? "more" : "fewer"}`, Math.abs(extra), say)] : []),
      ...(factor > 1 ? [say(`${KEY}Adds.factor`, { factor })] : []),
    ];
  });
  const isSame = given.every((words) => words.join() === given[0].join());
  const at = (words, i) => words.map((what) => say(`${KEY}Adds.at`, { what, target: targets[i].name }));
  parts.push(...(isSame ? (given[0] ?? []) : given.flatMap(at)));
  return parts.length ? say(`${KEY}Added`, { list: listed(parts, say) }) : "";
}

function stylesOf({ styles, isPaid }, choices, say) {
  return styles.map(({ id, refusal }) => {
    // Who to mark says more than what is wrong, unless too many are marked or the card takes no other target.
    const isAboutWhom = !isPaid && id in STYLE_TARGETS && /\.(none|wrongType)$/.test(refusal?.key ?? "");
    const hint = isAboutWhom ? say(`${KEY}Mark.${id}`) : "";
    return {
      id,
      name: say(`ANIMAPRIME.Card.StyleName.${id}`),
      effect: say(`${KEY}Style.${id}`),
      isChosen: () => choices.styleId === id,
      // The chosen one stays within reach, with the focus of the keyboard. What speaks against it stands beside it.
      isDisabled: Boolean(refusal) && choices.styleId !== id,
      hint: hint || (refusal ? say(refusal.key, refusal.data) : ""),
    };
  });
}

/** What a click on the gold button does, in words. */
function submitLabel({ type, dice, diceWithHelp }, { help }, say) {
  if (type === "skill") return counted(KEY + "Roll.dice", help ? diceWithHelp : dice, say);
  return say(`${KEY}Roll.${["strike", "achievement", "maneuver"].includes(type) ? type : "other"}`);
}

/** Title band: what it costs and what is rolled in any case. */
function headOf({ name, img, type, cost, isPaid, dice, targets }, say) {
  const costs = isPaid ? say(`${KEY}Paid`) : cost ? say(`${KEY}Cost`, { cost }) : say(`${KEY}Free`);
  const isEach = type === "strike" && targets.length > 1;
  const rolls = dice ? [say(`${KEY}${isEach ? "RollsEach" : "Rolls"}`, { dice })] : [];
  if (type === "skill") return { type, name, img, facts: [], aside: counted(KEY + "Dice", dice, say) };
  return { type, name, img, facts: [costs, ...rolls], aside: "" };
}

/** What a skill check asks. */
const skillBody = (choices, say) => ({
  isSkill: true,
  difficulties: Object.values(SKILL_DIFFICULTIES).map((value) => ({
    ...{ value, face: value < 6 ? `${value}+` : "6", name: say(`${KEY}Difficulty.${value}`) },
    isChosen: () => Number(choices.difficulty) === value,
  })),
  help: () => choices.help,
});

/** What an action asks: a style, or numbers for each target. */
function actionBody(options, choices, say) {
  const { budget, targets, styles } = options;
  const free = (field) => {
    const [left, most] = [freeOf(options, choices, field), budget[field]];
    return {
      sign: COUNTERS[field],
      left: Math.max(0, left),
      text: say(`${KEY}Left.${field}`, { most }),
      isUsedUp: left <= 0,
    };
  };
  const names = targets.map(({ name }) => name);
  return {
    styles: stylesOf(options, choices, say),
    aimed: styles.length && names.length ? say(`${KEY}Aimed`, { names: listed(names, say) }) : "",
    free: Object.keys(budget ?? {})
      .filter((field) => targets.some((_, i) => `${field}.${i}` in choices))
      .map(free),
    // A maneuver names its targets in one line, for they matter to some styles only.
    targets: styles.length
      ? []
      : targets.map((target, i) => ({
          // Two may look the same: by its unit the window knows that it is another.
          ...{ index: i, unit: target.unit, name: target.name, image: target.image },
          facts: factsOf(target, say),
          need: needOf(target, say),
          counters: budget ? counters(options, choices, target, i, say) : [],
          ...(target.damage !== null && {
            hasDamage: true,
            proposed: target.damage,
            damage: () => choices[`damage.${i}`],
            weakness: () => choices[`weakness.${i}`],
          }),
        })),
    added: addedText(options, choices, say),
  };
}

/**
 * What each part of the window draws. What the player puts into a field is a function, which a template calls: the field has
 * it already, and `DrawsChanges` does not count it as a change.
 * @param {Options} options
 * @param {Choices} choices
 * @param {string} refusal  Why the last choice cannot be used, in words.
 * @param {(key: string, data?: object) => string} say
 */
export const optionsView = (options, choices, refusal, say) => ({
  head: headOf(options, say),
  body: options.type === "skill" ? skillBody(choices, say) : actionBody(options, choices, say),
  refusal: { text: refusal },
  foot: footOf(submitLabel(options, choices, say), say),
});
