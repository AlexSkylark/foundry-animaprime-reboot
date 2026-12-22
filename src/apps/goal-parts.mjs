/**
 * What the window of a goal shows, as plain data (visual-identity.md, G27; rules-spec §5 and §8). No Foundry and no DOM in
 * here. Of a goal whose numbers are secret, only the percentage and the countdown are in what these functions return.
 *
 * @typedef {(key: string, data?: object) => string} Say
 *
 * @typedef {object} GoalView
 * @property {string} name
 * @property {string} img
 * @property {object} system    Of the actor, with its effects.
 * @property {object} stored    The same as it is stored.
 * @property {import("../rules/sides.mjs").Side|null} side  Null while its tokens disagree.
 * @property {boolean} isInPack
 * @property {boolean} isSecret   The reader may not know its numbers.
 * @property {boolean} mayChange  The GM.
 * @property {boolean} isEditing  The GM has pressed the pencil.
 */
import { stepper } from "./components.mjs";
import { sidePart } from "./unit-parts.mjs";

const KEY = "ANIMAPRIME.Goal.";

/** Where the numbers are that − and + change, below `system`. */
export const GOAL_COUNTS = {
  progress: "progressDice",
  difficulty: "difficulty",
  rounds: "loomingTurns",
  completions: "completions",
};

/** The text for one, or for any other number. */
const counted = (key, count, say) => say(`${KEY}${key}.${count === 1 ? "one" : "other"}`, { count });

/** @param {GoalView} view */
function headerPart({ name, img, side, mayChange, isEditing }, say) {
  return {
    name,
    img,
    label: side ? say(`${KEY}Of.${side}`) : say("TYPES.Actor.goal"),
    isEditing,
    pencil: mayChange ? { isPressed: isEditing } : null,
  };
}

/** Completing a goal takes its progress away, so a completed one is shown full. @param {GoalView} view */
function progressPart({ system, stored, side, isSecret }, say) {
  const { difficulty, progressPercent } = system;
  const { completed, progressDice } = stored;
  const percent = completed ? 100 : progressPercent;
  return {
    label: say(`${KEY}Progress`),
    text: isSecret ? `${percent}%` : `${completed ? difficulty : progressDice} / ${difficulty}`,
    width: Math.min(100, percent),
    isHostile: side !== "friendly",
  };
}

/** @param {GoalView} view */
function statePart({ stored, isSecret, mayChange }, say) {
  const { completed, loomingTurns, repeatable, completions } = stored;
  let note = "";
  if (repeatable && completions && !isSecret) note = counted("Completions", completions, say);
  // The GM has it beside the box to tick.
  else if (repeatable && !mayChange) note = say(`${KEY}MayRepeat`);
  return {
    completed: completed ? say(`${KEY}Completed`) : "",
    looming: !completed && loomingTurns > 0 ? counted("RoundsLeft", loomingTurns, say) : "",
    note,
  };
}

/** @param {GoalView} view */
function controlsPart(view, say) {
  const { stored, mayChange, isEditing } = view;
  if (!mayChange) return { isShown: false };
  const { completed, repeatable } = stored;
  const finish = { action: "toggleCompleted", name: "finish", label: say(KEY + (completed ? "Reopen" : "Complete")) };
  if (completed) return { isShown: true, finish };

  const kinds = ["progress", "difficulty", "rounds", ...(isEditing && repeatable ? ["completions"] : [])];
  const counts = kinds.map((kind) => {
    const value = stored[GOAL_COUNTS[kind]];
    const label = say(`${KEY}Count.${kind}`);
    const steps = stepper(say, { action: "stepCount", of: label, id: kind, kind, isLeast: value <= 0 });
    // No rounds: it does not count down.
    return { pool: kind, label, value: kind === "rounds" && !value ? "—" : String(value), isPlain: true, ...steps };
  });
  return { isShown: true, counts, side: sidePart({ ...view, isGM: true }, say), isOpen: true, repeatable, finish };
}

/** What draws each part, by its name in the PARTS of the window. */
export const GOAL_CONTENT = {
  header: headerPart,
  progress: progressPart,
  state: statePart,
  controls: controlsPart,
};
