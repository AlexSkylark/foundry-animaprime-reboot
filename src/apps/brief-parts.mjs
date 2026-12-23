/**
 * What the reduced window shows of a unit, as plain data (visual-identity.md, G24 and G26). No Foundry and no DOM in here.
 * Of a unit whose numbers are secret, no number is in what these functions return but those a player may know (rules-spec
 * Q46, Q67 and Q69): its power scale, the wounds it has suffered and how long its conditions last.
 *
 * @typedef {(key: string, data?: object) => string} Say
 *
 * @typedef {object} BriefView
 * @property {string} name
 * @property {string} img
 * @property {string} type      Of the actor.
 * @property {object} system    Of the actor, with its effects.
 * @property {object} stored    The same as it is stored.
 * @property {number} defense   With conditions.
 * @property {boolean} isFallen
 * @property {Record<string, true|number>} conditions
 * @property {Record<string, import("./lasting.mjs").Time>} times  Of the conditions that end by themselves.
 * @property {{ id: string, icon: string }[]} allConditions  Icons as paths.
 * @property {boolean} isSecret  The reader may not know its numbers.
 */
import { readouts, woundTrack } from "./components.mjs";
import { chipsPart, scaleText } from "./unit-parts.mjs";

const KEY = "ANIMAPRIME.Component.";

/** Up to so many wounds of an enemy are circles, as on the sheet. */
const MOST_WOUNDS = 9;

/** What is told of its wounds and its threat. */
const linesOf = ({ stored, defense, isFallen }, say) =>
  readouts({ threat: stored.threatDice, defense, wounds: stored.health.value, isFallen }, say).lines;

/** @param {BriefView} view */
function headerPart({ name, img, type, system, isFallen }, say) {
  return {
    name,
    img,
    label: say(`TYPES.Actor.${type}`),
    scale: scaleText(system, say),
    isFallen,
  };
}

/**
 * The wounds as circles with their number beside them, or beyond the most the number alone. For an enemy they are only those
 * it has suffered, and nothing here may depend on how many it can take; once it is knocked out they are not told.
 * @param {BriefView} view
 */
function healthPart(view, say) {
  const { stored, system, defense, isFallen, isSecret } = view;
  const wounds = stored.health.value;
  if (isSecret) {
    const circles = Array(wounds > MOST_WOUNDS ? 0 : wounds).fill(true);
    return { ...linesOf(view, say)[0], ...(!isFallen && { count: String(wounds), circles, isSmall: wounds > 6 }) };
  }
  const track = woundTrack({ wounds, max: system.health.max, defense }, say);
  return {
    id: "health",
    label: say(`${KEY}Readout.health`),
    word: isFallen ? say(`${KEY}Defeated`) : "",
    track: { ...track, ...(track.total ? { circles: [] } : { total: String(wounds) }) },
  };
}

/** Of an enemy the word alone, in its colour. @param {BriefView} view */
function threatPart(view, say) {
  if (view.isSecret) return { ...linesOf(view, say)[1], marks: null };
  return { id: "threat", label: say(`${KEY}Pool.threat`), sign: "threat", word: String(view.stored.threatDice) };
}

/** What draws each part, by its name in the PARTS of the window. */
export const BRIEF_CONTENT = {
  header: headerPart,
  health: healthPart,
  threat: threatPart,
  chips: (view, say) => {
    const { isShown, conditions, counts } = chipsPart(view, say);
    return { isShown, chips: [...conditions, ...counts] };
  },
};
