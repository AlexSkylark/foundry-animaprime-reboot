/**
 * What the reduced window shows of a unit, as plain data (visual-identity.md, G24 and G26). No Foundry and no DOM in here.
 * Of a unit whose numbers are secret, no number is in what these functions return.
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

/** The readouts of health and threat. The GM's mark knocks out as well, and a unit without wounds to take never falls. */
function linesOf({ stored, defense, isFallen }, say) {
  const { value, max } = stored.health;
  const [wounds, maxWounds] = isFallen ? [1, 1] : max ? [value, max] : [0, 1];
  return readouts({ threat: stored.threatDice, defense, wounds, maxWounds }, say).lines;
}

/** @param {BriefView} view */
function headerPart({ name, img, type, system, isFallen, isSecret }, say) {
  return {
    name,
    img,
    label: say(`TYPES.Actor.${type}`),
    scale: isSecret ? "" : scaleText(system, say),
    isFallen,
  };
}

/** @param {BriefView} view */
function healthPart(view, say) {
  const { stored, system, defense, isFallen, isSecret } = view;
  if (isSecret) return linesOf(view, say)[0];
  return {
    id: "health",
    label: say(`${KEY}Readout.health`),
    word: isFallen ? say(`${KEY}Defeated`) : "",
    track: woundTrack({ wounds: stored.health.value, max: system.health.max, defense }, say),
  };
}

/** @param {BriefView} view */
function threatPart(view, say) {
  if (view.isSecret) return linesOf(view, say)[1];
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
