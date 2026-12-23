/**
 * Playing a card, with all that a client needs for it: a file on demand like a window (ADR-0009), because nothing of it is
 * needed before somebody plays. The entry point makes its functions public.
 */
import { commitCard, rerollCard } from "./asking.mjs";
import { finishCard, rollOpened } from "./opened-card.mjs";
import { chooseOptions } from "./options-dialog.mjs";
import { createPlay } from "./play.mjs";

export { commitCard, finishCard, rerollCard };
export const { useItem, checkSkill, rollLuck, retractBoost } = createPlay(chooseOptions, rollOpened);
