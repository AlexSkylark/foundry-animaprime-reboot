/**
 * The queries that check a skill and roll for luck (rules-spec §2): rolls without a turn, a cost or anything to apply. GM's
 * client only, in a file of its own beside src/gm.mjs. A skill check that waits is rolled again and committed like a card, in
 * use-action.mjs.
 */
import { nameOf } from "../documents/units.mjs";
import { describeBeing } from "./beings.mjs";
import { prepareLuckRoll, prepareSkillCheck } from "./check-logic.mjs";
import { QueryRefusal } from "./queries.mjs";
import { answerIfKnown, findPlayed, post, roll } from "./use-action.mjs";

/** @typedef {import("./use-action.mjs").ActionAnswer} ActionAnswer */

export const checkQueries = {
  /**
   * @param {{ unit: string, item: string|null, difficulty: number, help: boolean, mode?: string }} data  `item` null
   *   without a trait. For `mode` see `audienceOf`.
   * @returns {Promise<ActionAnswer>}
   */
  async checkSkill(data, context) {
    const known = answerIfKnown(context);
    if (known) return known;
    const { unit, item } = findPlayed(data, context.user);
    if (item && item.type !== "skill") throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
    const skill = item && { uuid: item.uuid, name: item.name, img: item.img, rating: item.system.rating };
    const { difficulty, help } = data;
    const prepared = prepareSkillCheck({ owner: describeBeing(unit), skill, difficulty, help });
    return post(roll(prepared, nameOf(unit)), [unit], context, data.mode);
  },

  /**
   * @param {{ unit: string, mode?: string }} data  For `mode` see `audienceOf`.
   * @returns {Promise<ActionAnswer>}
   */
  async rollLuck(data, context) {
    const known = answerIfKnown(context);
    if (known) return known;
    const { unit } = findPlayed({ unit: data?.unit, item: null }, context.user);
    const rolled = roll(prepareLuckRoll({ owner: describeBeing(unit) }), nameOf(unit));
    return post(rolled, [unit], context, data.mode);
  },
};
