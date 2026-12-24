/**
 * The shared components: each function returns what one partial of templates/components draws. No Foundry and no DOM
 * in here; words come through `say(key, data)`. What a reader must not know is not in the context at all.
 *
 * Partials stand on a surface (.ap-on-dark, .ap-on-paper, .ap-on-plain) inside an .animaprime element. `.ap-pools` and
 * `.ap-cards` go by the width of the nearest `.ap-area`.
 *
 * A window that uses them has `tag: "form"`. While a button outside a form has the focus, Foundry takes Tab and Space for
 * its own shortcuts (next token, pause). Only the `button` partial does without, as it also stands in the chat.
 *
 * Actions of the partials, for the `actions` of the application (`this` finds its document from the element):
 * - `stepPool`   data-pool, data-by (-1 or 1)
 * - `stepWound`  data-by
 * - `stepCount`  data-kind (edge, guard, counter or boost), data-by
 * - `useCard`    the card is `target.closest(".ap-card")` (data-item-id). Do nothing when it has `data-unusable`.
 * - `openCard`   the same
 * - `tab`        Foundry's own, with data-group and data-tab
 * - a button of the `button` partial has the `action` it is given; one of `choice` too, with data-value
 *
 * A − or + at its limit and the last wound circle are off by `aria-disabled` alone. With `disabled` they would drop the
 * keyboard focus, and the next Tab would select a token on the map. So a handler asks `isOff(target)` first.
 */
import { templatePath } from "../config/constants.mjs";
import { conditionStrength } from "../rules/conditions.mjs";
import { threatReadout } from "../rules/readouts.mjs";
import { UNTRAINED_DICE } from "../rules/skill.mjs";

const KEY = "ANIMAPRIME.Component.";
const PARTIALS =
  "button card chat-frame chat-section chip choice defense die pool portrait reading readouts sign spin step tabs wounds".split(
    " ",
  );

/** Partial name to file. The partials name each other this way. */
export const COMPONENTS = Object.fromEntries(PARTIALS.map((n) => [`ap-${n}`, templatePath(`components/${n}.hbs`)]));

/** Registers the partials. Await it before the first render of a template that uses them. */
export const loadComponents = () => foundry.applications.handlebars.loadTemplates(COMPONENTS);

/** The words of a key, in the language of the user. The windows give it to what they draw. */
export const say = (key, data) => game.i18n.localize(key, data);

/** Whether a button that was pressed is to do nothing. @param {HTMLElement} target */
export const isOff = (target) => target.getAttribute("aria-disabled") === "true";

/** @typedef {(key: string, data?: object) => string} Say */

/** The words for one of something and for several: a text with `one` and `other`. */
export const counted = (key, count, say) => say(`${key}.${count === 1 ? "one" : "other"}`, { count });

/** A power scale, "+1" or "−1", and nothing for the ordinary one. */
export const signedScale = (scale) => (scale ? (scale > 0 ? `+${scale}` : `−${-scale}`) : "");

/** What a trait adds to the dice of a generic roll, "+1" for three dice. */
export const traitLevel = (rating) => signedScale(rating - UNTRAINED_DICE) || "+0";

/** "a, b, c", and no rule for each language: the parts stand side by side. */
export const listed = (parts, say) => parts.reduce((left, right) => say(`${KEY}List`, { left, right }));

/**
 * @typedef {object} StepView  A − or + button.
 * @property {string} action
 * @property {-1|1} by
 * @property {string} label       Its spoken name.
 * @property {string} name        Tells Foundry which button to give the focus back to after a render.
 * @property {boolean} isDisabled  At its limit. It keeps the keyboard focus, so it can still be pressed: see `isOff`.
 */

/**
 * The two buttons of a number. For a number without a component of its own, see goal-parts.mjs.
 * @returns {{ less: StepView, more: StepView }}
 */
export function stepper(say, { action, of, id, isLeast, isMost, ...data }) {
  const one = (by, key, isDisabled) => {
    const label = say(`${KEY}Step.${key}`, { name: of });
    return { action, by, label, name: `${action}.${id}.${by}`, isDisabled, ...data };
  };
  return { less: one(-1, "Less", isLeast), more: one(1, "More", isMost) };
}

/**
 * A pool of dice, or the rerolls (small and without a box).
 * @param {object} input
 * @param {"focus"|"strike"|"charge"|"threat"|"rerolls"} input.pool
 * @param {number} input.value
 * @param {number|null} [input.max]  Focus, or the charge of a vehicle. + stops there.
 * @param {boolean} [input.canEdit]  Without it there are no buttons.
 * @param {Say} say
 */
export function poolCounter({ pool, value, max = null, canEdit }, say) {
  const label = say(`${KEY}Pool.${pool}`);
  const hasMax = max !== null;
  // Diamonds: focus only, and only while they can still be counted at a glance.
  const count = pool === "focus" && hasMax ? Math.max(value, max) : 0;
  return {
    pool,
    label,
    value: String(value),
    limit: hasMax ? `/ ${max}` : "",
    isPlain: pool === "rerolls",
    diamonds: count > 7 ? [] : Array.from({ length: count }, (_, i) => ({ isFull: i < value, isExtra: i >= max })),
    ...(canEdit &&
      stepper(say, {
        action: "stepPool",
        of: label,
        id: pool,
        pool,
        isLeast: value <= 0,
        isMost: hasMax && value >= max,
      })),
  };
}

/**
 * Wound circles and the defense diamond. Of an enemy seen by a player `max` has to be what it has suffered, and
 * `label` is not shown (brief-parts.mjs).
 * @param {object} input
 * @param {number} input.wounds  Taken.
 * @param {number} input.max     That the unit can take.
 * @param {number|null} [input.defense]  With conditions counted. None, no diamond.
 * @param {boolean} [input.canEdit]
 * @param {number} [input.most]  So many circles have room.
 * @param {Say} say
 */
export function woundTrack({ wounds, max, defense = null, canEdit, most = 9 }, say) {
  const isDefeated = wounds >= max;
  const isMany = max > most;
  // With more wounds: one circle, red when there are any, and the numbers. Who may change them heals with it, and gets an empty
  // one to take another.
  const length = isMany ? (canEdit ? 2 : 1) : max;
  const circles = Array.from({ length }, (_, i) => {
    const isTaken = i < (isMany ? Math.min(wounds, 1) : wounds);
    if (!canEdit) return { isTaken };
    const isHealing = isMany ? i === 0 : isTaken;
    const by = isHealing ? -1 : 1;
    const label = say(`${KEY}Wounds.${isHealing ? "Heal" : "Take"}`);
    const isDisabled = isHealing ? wounds <= 0 : isDefeated;
    return { isTaken, by, label, name: `stepWound.${i}`, isDisabled };
  });
  return {
    circles,
    isSmall: max > 6 && !isMany,
    total: isMany ? `${wounds} / ${max}` : "",
    isEditable: Boolean(canEdit),
    isDefeated,
    defeated: isDefeated ? say(`${KEY}Defeated`) : "",
    label: say(`${KEY}Wounds.Count`, { wounds, max }),
    hasDefense: defense !== null,
    defense: String(defense),
    defenseLabel: defense === null ? "" : say(`${KEY}Wounds.Defense`, { defense }),
  };
}

/** How many wounds an enemy has suffered, in words. How many it can take is not in it (rules-spec Q69). */
export function sufferedText({ wounds, isFallen }, say) {
  if (isFallen) return say(`${KEY}Defeated`);
  return wounds ? counted(`${KEY}Suffered`, wounds, say) : say(`${KEY}Unhurt`);
}

/**
 * What players see of an enemy instead of its numbers: the wounds it has suffered, and for its threat a word.
 * `band` is the key of the word, and gives the colour.
 * @param {{ threat: number, defense: number, wounds: number, isFallen: boolean }} numbers
 * @param {Say} say
 * @returns {{ lines: { id: "health"|"threat", label: string, word: string, band?: string }[] }}
 */
export function readouts({ threat, defense, wounds, isFallen }, say) {
  const { key } = threatReadout(threat, defense);
  return {
    lines: [
      { id: "health", label: say(`${KEY}Readout.health`), word: sufferedText({ wounds, isFallen }, say) },
      { id: "threat", label: say(`${KEY}Readout.threat`), word: say(`${KEY}Threat.${key}`), band: key },
    ],
  };
}

const HELPFUL = ["boosted", "supported", "shielded", "quickened", "empowered"];

/** How long a condition still lasts, in words. @param {import("./lasting.mjs").Time} time  @param {Say} say */
export const timeText = ({ kind, count }, say) => say(`${KEY}Lasts.${kind}`, { count });

/**
 * @param {object} input
 * @param {string} input.id  Of the condition.
 * @param {true|number|null} [input.strength]  Shown only when it is not the rules' own, and never to a hostile reader.
 * @param {string} input.icon  Path.
 * @param {import("./lasting.mjs").Time|null} [input.time]  How long it still lasts, for everybody (rules-spec Q67).
 * @param {boolean} [input.isHostileToReader]  The unit is an enemy of who looks.
 * @param {Say} say
 */
export function conditionChip({ id, strength = null, icon, time = null, isHostileToReader }, say) {
  const value = conditionStrength(id, strength ?? true);
  const isShown = !isHostileToReader && value !== conditionStrength(id, true);
  return {
    condition: id,
    name: say(`ANIMAPRIME.Condition.${id}`),
    icon,
    isHelpful: HELPFUL.includes(id),
    value: isShown ? String(value) : "",
    time: time ? { count: String(time.count), label: timeText(time, say) } : null,
  };
}

/**
 * Edge dice, guard dice, the GM's counter or an armed boost.
 * @param {object} input
 * @param {"edge"|"guard"|"counter"|"boost"} input.kind
 * @param {number|null} [input.value]
 * @param {string} [input.name]  The counter's or the boost's own.
 * @param {boolean} [input.canEdit]
 * @param {boolean} [input.isHostileToReader]  No number then, and no buttons.
 * @param {Say} say
 */
export function countChip({ kind, value = null, name, canEdit, isHostileToReader }, say) {
  const of = name || say(`${KEY}Chip.${kind}`);
  const isShown = !isHostileToReader && value !== null;
  return {
    kind,
    name: of,
    isHelpful: true,
    value: isShown ? String(value) : "",
    ...(canEdit && isShown && stepper(say, { action: "stepCount", of, id: kind, kind, isLeast: value <= 0 })),
  };
}

/** The words of a gain table, or of its `gainCode`: faces that give the same in a row as one range: "1–2 fail, 3–5 strike, 6 charge". */
function gainText(gain, say) {
  const runs = [];
  for (let face = 1; face <= 6; face++) {
    const given = Number(gain[`r${face}`] ?? gain[face - 1]);
    if (runs.at(-1)?.given === given) runs.at(-1).to = face;
    else runs.push({ given, from: face, to: face });
  }
  const parts = runs.map(({ given, from, to }) => {
    const word = ["fail", "strike", "charge"][given];
    return say(`${KEY}Gain.${word}`, { faces: from === to ? String(from) : `${from}–${to}` });
  });
  return listed(parts, say);
}

function linesOf(system, changed, say) {
  const word = (key, data) => say(`${KEY}Card.${key}`, data);
  /** What a GM changed for one use, with what the card says. */
  const both = (key, show = String) => {
    const [now, was] = [changed, system].map((from) => from[key] && show(from[key]));
    return now ? `${now} (${word("Was", { value: was || "—" })})` : was;
  };
  const types = system.actionTypes && [...system.actionTypes].map((type) => say(`TYPES.Item.${type}`));
  return [
    ["", system.description],
    [word("Fires"), system.fires && say(`ANIMAPRIME.Fires.${system.fires}`)],
    [word("Trigger"), system.trigger],
    [word("For"), types && (types.length ? listed(types, say) : word("AnyAction"))],
    [say("ANIMAPRIME.Action.Damage"), both("damage")],
    [word("Gain"), both("gain", (gain) => gainText(gain, say))],
    // The card says these two only when they are changed.
    [
      say("ANIMAPRIME.Once.Field.targetSide"),
      changed.targetSide && both("targetSide", (side) => say(`ANIMAPRIME.TargetSide.${side}`)),
    ],
    ["", "raisesFallen" in changed && say(`ANIMAPRIME.Once.Reach.${changed.raisesFallen}`)],
    [word("Effect"), system.effect],
    [word("Also"), system.additionalEffect],
  ]
    .filter(([, text]) => text)
    .map(([label, text]) => ({ label, text }));
}

function cellsOf(system, changed, isCostShort, say) {
  const show = (key, value) => {
    if (key === "targets" && value === 99) return say(`${KEY}Card.All`);
    return key === "range" ? say(`ANIMAPRIME.Range.${value}`) : String(value);
  };
  return ["cost", "roll", "sdl", "targets", "range"]
    .filter((key) => (key === "cost" ? system.cost > 0 || changed.cost > 0 : (system[key] ?? "") !== ""))
    .map((key) => {
      const isChanged = changed[key] !== undefined;
      const old = isChanged ? show(key, system[key] ?? 0) : "";
      return {
        key,
        label: say(`${KEY}Cell.${key}`),
        title: say(`${KEY}CellName.${key}`),
        sign: key === "cost" ? "charge" : "",
        value: show(key, isChanged ? changed[key] : system[key]),
        old,
        was: isChanged ? say(`${KEY}Card.Was`, { value: old }) : "",
        isCostShort: key === "cost" && Boolean(isCostShort),
      };
    });
}

/**
 * @param {object} card
 * @param {string} [card.id]  Of the item.
 * @param {string} card.name
 * @param {string} card.img
 * @param {string} card.type    Type of the item.
 * @param {object} card.system  Of the item (src/data/item-models.mjs), as it is stored.
 * @param {boolean} [card.isScripted]
 * @param {boolean} [card.canOpen]  A scripted card then has the gear.
 * @param {boolean} [card.isUsable]
 * @param {string} [card.reason]    Why it cannot be used, in words.
 * @param {boolean} [card.isCostShort]  The reason is the cost: its cell is marked.
 * @param {import("../documents/once.mjs").Change} [card.changed]  What the GM changed for this use; `system` keeps the old
 *   values.
 * @param {Say} say
 */
export function actionCard(card, say) {
  const { id = "", name, img, type, system, isScripted, canOpen, isUsable = true, changed = {} } = card;
  const cells = cellsOf(system, changed, card.isCostShort, say);
  return {
    id,
    type,
    typeLabel: say(`TYPES.Item.${type}`),
    name,
    img,
    isGear: Boolean(isScripted && canOpen),
    gearLabel: say(`${KEY}Card.Open`, { name }),
    isUsable,
    reason: isUsable ? "" : (card.reason ?? ""),
    lines: linesOf(system, changed, say),
    cells,
    isStacked: cells.length > 4,
    note: Object.keys(changed).length ? say(`${KEY}Card.OnceOnly`) : "",
  };
}

/** The sign of each kind of die (G2). Ability, luck and the dice of a maneuver itself have none. */
const SIGNS = {
  strike: "strike",
  focus: "focus",
  threat: "threat",
  progress: "progress",
  bonus: "bonus",
  edge: "edge",
  condition: "condition",
  reckless: "bonus",
  quickened: "condition",
  supported: "condition",
};
const isUnrolled = (face) => String(face).startsWith("×");

/**
 * How one die of `cardContext` (chat-card-context.mjs) is drawn.
 * @param {object} die
 * @param {string} die.kind
 * @param {string} die.face    "×3" for dice that were not rolled.
 * @param {string} die.result
 * @param {string} die.label   The same in words: its name for screen readers and its tooltip.
 * @param {string} [die.type]  Of the card. Only in a trait check is a six marked (G3).
 * @param {boolean} [die.isCancelled]
 */
export function dieView({ kind, face, result, label, type, isCancelled }) {
  const gain = !isCancelled && (result === "strike" || result === "charge") ? result : "";
  let tone = "plain";
  if (isUnrolled(face)) tone = "unrolled";
  else if (isCancelled) tone = "plain";
  else if (result === "voided") tone = "lost";
  else if (gain) tone = gain;
  else if (type === "skill" && Number(face) === 6) tone = "six";
  else if (["success", "positive", "threat", "noThreat"].includes(result)) tone = "success";
  // Of a success in a strike that did not hit: whether it gives threat.
  const threat = isCancelled ? "" : ({ threat: "some", noThreat: "none" }[result] ?? "");
  return { kind, face, label, tone, threat, gain, sign: SIGNS[kind] ?? "" };
}

/** The dice rolled, in words by kind, when there is more than one kind: "▲ 3 strike  ◆ 1 focus". */
export function diceLegend(dice, say) {
  const counts = new Map();
  for (const { kind, face } of dice) if (!isUnrolled(face)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  if (counts.size < 2) return [];
  return [...counts].map(([kind, count]) => ({
    sign: SIGNS[kind] ?? "",
    text: say(`${KEY}Legend.${kind}`, { count }),
  }));
}

/**
 * The frame of a chat card. Every text is ready to show.
 * @param {object} frame
 * @param {string} [frame.speaker]  Without one there is no head: in the chat it is Foundry's.
 * @param {string} [frame.when]
 * @param {string} [frame.img]
 * @param {string} frame.kind   The label above the name.
 * @param {string} frame.name
 * @param {string} [frame.note]  Beside the label, as a difficulty.
 * @param {string[]} [frame.details]  Below the name, as the boost it was played with.
 * @param {string[]} [frame.texts]  On paper, as the card of a power.
 * @param {string} [frame.textsLabel]  Then the texts are closed, and this opens them.
 * @param {string} [frame.aimed]  Whom it is aimed at, when nothing is rolled at them.
 * @param {{ title?: string, chip?: object, notes?: string[], dice?: ReturnType<typeof dieView>[],
 *   legend?: ReturnType<typeof diceLegend>, facts?: string[], isFolded?: boolean,
 *   result?: { tone: "success"|"partial"|"failure"|"critical"|"cancelled", text: string } }[]
 * } [frame.sections]  One for each target. A folded one shows title and result until it is opened.
 * @param {{ text: string, actions?: { action: string, label: string, isMain?: boolean }[] }|null} [frame.waiting]
 * @param {boolean} [frame.isCancelled]
 */
export const chatFrame = ({ sections = [], waiting = null, ...frame }) => ({ ...frame, sections, waiting });

/**
 * One of a few, all in view.
 * @typedef {object} ChoiceView  Of the partial `choice`, which needs nothing worked out.
 * @property {string} action
 * @property {string} label  Its spoken name.
 * @property {{ value: string, label: string, isPressed: boolean }[]} options
 */

/**
 * @param {{ id: string, label: string, isActive?: boolean }[]} tabs
 * @param {string} [group]  Of `tabGroups`.
 */
export const tabStrip = (tabs, group = "primary") => ({ group, tabs, isCrowded: tabs.length > 3 });
