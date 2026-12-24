/** The queries that check a skill and roll for luck (rules-spec §2): no fight, no turn, no cost. GM's client only. */
import { nameOf } from "../documents/units.mjs";
import { describeBeing } from "./beings.mjs";
import { prepareFreeRoll, prepareLuckRoll, prepareSkillCheck } from "./check-logic.mjs";
import { applyChanges } from "./documents.mjs";
import { QueryRefusal } from "./queries.mjs";
import { answerFor, answerIfKnown, audienceOf, createCards, findPlayed, post, roll } from "./use-action.mjs";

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

  /**
   * A roll for somebody without a sheet, for a GM.
   * @param {{ who: string, name: string, dice: number, difficulty: number, mode?: string }} data  `who` stands above the
   *   card, `name` on it; both may be empty. For `mode` see `audienceOf`.
   * @returns {Promise<ActionAnswer>}
   */
  async rollFree(data, { user, requestId }) {
    if (!user.isGM) throw new QueryRefusal("ANIMAPRIME.Turn.OnlyGM");
    const known = game.messages.get(requestId);
    if (known) return answerFor(known);
    const { type, system } = roll(prepareFreeRoll(data ?? {}), "");
    const message = {
      ...{ _id: requestId, type, author: game.user.id, speaker: { alias: String(data.who ?? "") } },
      ...audienceOf(user, data.mode),
      sound: CONFIG.sounds.dice,
      system: { ...system, user: user.id },
    };
    await applyChanges([], [createCards([message])]);
    return { message: `ChatMessage.${requestId}`, state: system.state, notices: [] };
  },
};
