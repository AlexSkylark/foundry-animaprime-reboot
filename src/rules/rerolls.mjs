/** Rolling again (rules-spec §9). */

/** Actor types whose rerolls count. Every unit has the field; on the others it does nothing (Q8). */
const REROLLERS = ["character", "vehicle"];

/**
 * May this unit roll its pending roll again? One reroll replaces the whole set, for all targets.
 * @param {{ type: string, reroll?: number }} unit  `type` is the actor's own, whatever side it is on.
 */
export const mayReroll = ({ type, reroll = 0 }) => REROLLERS.includes(type) && reroll > 0;
