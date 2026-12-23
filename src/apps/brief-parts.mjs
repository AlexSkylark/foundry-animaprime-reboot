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
import { readouts, sufferedText, woundTrack } from "./components.mjs";
import { chipsPart, scaleText } from "./unit-parts.mjs";

const KEY = "ANIMAPRIME.Component.";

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
function healthPart({ stored, system, isFallen, isSecret }, say) {
  const wounds = stored.health.value;
  const line = { id: "health", label: say(`${KEY}Readout.health`), word: isFallen ? say(`${KEY}Defeated`) : "" };
  if (isSecret && isFallen) return line;
  const track = woundTrack({ wounds, max: isSecret ? wounds : system.health.max }, say);
  return {
    ...line,
    spoken: isSecret ? sufferedText({ wounds }, say) : track.label,
    circles: track.total ? [] : track.circles,
    isSmall: track.isSmall,
    count: isSecret ? String(wounds) : track.total || String(wounds),
  };
}

/** Of an enemy the word alone, in its colour. Of a friend the dice with the defense they are measured by. @param {BriefView} view */
function threatPart({ stored, defense, isSecret }, say) {
  if (isSecret) return readouts({ threat: stored.threatDice, defense }, say).lines[1];
  return {
    ...{ id: "threat", label: say(`${KEY}Pool.threat`), sign: "threat", word: String(stored.threatDice) },
    ...{ hasDefense: true, defense: String(defense), defenseLabel: say(`${KEY}Wounds.Defense`, { defense }) },
  };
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
